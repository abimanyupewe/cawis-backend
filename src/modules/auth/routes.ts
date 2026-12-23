import { and, eq, isNull } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import type { Env } from '../../config/env.js'
import type { Database } from '../../infrastructure/database/client.js'
import { refreshTokens, users } from '../../infrastructure/database/schema/index.js'
import { AppError } from '../../shared/errors/app-error.js'
import { parseJsonBody } from '../../shared/http/validate.js'
import type { AppEnv } from '../../shared/types.js'
import { hashPassword, verifyPassword } from './password.js'
import {
  accessTokenExpiresInSeconds,
  generateRefreshToken,
  hashRefreshToken,
  refreshTokenExpiry,
  signAccessToken,
} from './tokens.js'

const credentialsSchema = z
  .object({
    email: z.string().trim().email().max(320),
    password: z.string().min(8).max(128),
  })
  .transform((data) => ({ ...data, email: data.email.toLowerCase() }))

const refreshSchema = z.object({
  refresh_token: z.string().min(1).max(512),
})

type UserPublic = { id: string; email: string | null }

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  if ('code' in error && (error as { code?: unknown }).code === '23505') return true
  return 'cause' in error && isUniqueViolation((error as { cause?: unknown }).cause)
}

async function issueSession(db: Database, env: Env, user: UserPublic) {
  const accessToken = await signAccessToken(env, user.id)
  const refreshToken = generateRefreshToken()
  await db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt: refreshTokenExpiry(env),
  })
  return {
    user,
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: 'Bearer',
    expires_in: accessTokenExpiresInSeconds(env),
  }
}

export function createAuthRoutes(db: Database, env: Env) {
  const routes = new Hono<AppEnv>()

  routes.post('/register', async (c) => {
    const { email, password } = await parseJsonBody(c, credentialsSchema)

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.authSubject, email))
      .limit(1)
    if (existing) {
      throw new AppError(409, 'CONFLICT', 'Email already registered.')
    }

    const passwordHash = await hashPassword(password)
    let user: UserPublic
    try {
      const [created] = await db
        .insert(users)
        .values({ authSubject: email, email, passwordHash })
        .returning({ id: users.id, email: users.email })
      user = created
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(409, 'CONFLICT', 'Email already registered.')
      }
      throw error
    }

    const session = await issueSession(db, env, user)
    return c.json(
      { data: session, meta: { request_id: c.get('requestId') } },
      201,
    )
  })

  routes.post('/login', async (c) => {
    const { email, password } = await parseJsonBody(c, credentialsSchema)
    const [user] = await db
      .select({ id: users.id, email: users.email, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.authSubject, email))
      .limit(1)

    if (!user || !(await verifyPassword(user.passwordHash, password))) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Invalid email or password.')
    }

    const session = await issueSession(db, env, { id: user.id, email: user.email })
    return c.json({ data: session, meta: { request_id: c.get('requestId') } })
  })

  routes.post('/refresh', async (c) => {
    const { refresh_token } = await parseJsonBody(c, refreshSchema)
    const tokenHash = hashRefreshToken(refresh_token)
    const [current] = await db
      .select({
        id: refreshTokens.id,
        userId: refreshTokens.userId,
        expiresAt: refreshTokens.expiresAt,
        revokedAt: refreshTokens.revokedAt,
      })
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1)

    if (!current || current.revokedAt || current.expiresAt <= new Date()) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired refresh token.')
    }

    const [user] = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.id, current.userId))
      .limit(1)
    if (!user) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired refresh token.')
    }

    const newRefreshToken = generateRefreshToken()
    await db.transaction(async (tx) => {
      const revoked = await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.id, current.id), isNull(refreshTokens.revokedAt)))
        .returning({ id: refreshTokens.id })
      if (revoked.length === 0) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired refresh token.')
      }
      await tx.insert(refreshTokens).values({
        userId: user.id,
        tokenHash: hashRefreshToken(newRefreshToken),
        expiresAt: refreshTokenExpiry(env),
      })
    })

    const accessToken = await signAccessToken(env, user.id)
    return c.json({
      data: {
        user,
        access_token: accessToken,
        refresh_token: newRefreshToken,
        token_type: 'Bearer',
        expires_in: accessTokenExpiresInSeconds(env),
      },
      meta: { request_id: c.get('requestId') },
    })
  })

  routes.post('/logout', async (c) => {
    const { refresh_token } = await parseJsonBody(c, refreshSchema)
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(refreshTokens.tokenHash, hashRefreshToken(refresh_token)),
          isNull(refreshTokens.revokedAt),
        ),
      )
    return c.json({ data: { success: true }, meta: { request_id: c.get('requestId') } })
  })

  return routes
}
