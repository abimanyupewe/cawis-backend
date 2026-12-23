import 'dotenv/config'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/create-app.js'
import { loadEnv } from '../src/config/env.js'
import { createDatabase } from '../src/infrastructure/database/client.js'
import { users } from '../src/infrastructure/database/schema/index.js'
import { parseDurationMs } from '../src/modules/auth/tokens.js'

describe('token duration', () => {
  it('parses supported units and rejects invalid values', () => {
    expect(parseDurationMs('15m')).toBe(900_000)
    expect(parseDurationMs('30d')).toBe(2_592_000_000)
    expect(() => parseDurationMs('forever')).toThrow(/Invalid duration/)
  })
})

const dbReady = Boolean(
  process.env.DATABASE_URL &&
    process.env.AUTH_JWT_SECRET &&
    process.env.AUTH_JWT_ISSUER &&
    process.env.AUTH_JWT_AUDIENCE,
)

const suite = dbReady ? describe : describe.skip

suite('auth and user flow', () => {
  let app: ReturnType<typeof createApp>
  let pool: ReturnType<typeof createDatabase>['pool']
  let db: ReturnType<typeof createDatabase>['db']
  let email: string
  let userId: string | undefined
  let accessToken: string
  let refreshToken: string

  beforeAll(() => {
    const env = loadEnv(process.env)
    const database = createDatabase(env.DATABASE_URL)
    pool = database.pool
    db = database.db
    app = createApp(env, { db })
    email = `auth-test-${crypto.randomUUID()}@example.com`
  })

  afterAll(async () => {
    if (userId) await db.delete(users).where(eq(users.id, userId))
    await pool.end()
  })

  const post = (path: string, body: unknown, token?: string) =>
    app.request(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    })

  it('rejects invalid registration payloads and credentials', async () => {
    const invalid = await post('/api/v1/auth/register', { email: 'bad', password: 'short' })
    expect(invalid.status).toBe(400)
    expect((await invalid.json()).error.code).toBe('VALIDATION_ERROR')

    const malformed = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid',
    })
    expect(malformed.status).toBe(400)
    expect((await malformed.json()).error.code).toBe('VALIDATION_ERROR')
  })

  it('registers a user and rejects duplicate email', async () => {
    const res = await post('/api/v1/auth/register', { email, password: 'password123' })
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.data.user.email).toBe(email)
    expect(body.data.access_token).toBeTruthy()
    expect(body.data.refresh_token).toBeTruthy()
    expect(body.data.token_type).toBe('Bearer')
    expect(body.data.expires_in).toBe(900)
    userId = body.data.user.id
    accessToken = body.data.access_token
    refreshToken = body.data.refresh_token

    const duplicate = await post('/api/v1/auth/register', { email, password: 'password123' })
    expect(duplicate.status).toBe(409)
    expect((await duplicate.json()).error.code).toBe('CONFLICT')
  })

  it('logs in only with the correct password', async () => {
    const wrong = await post('/api/v1/auth/login', { email, password: 'wrongpassword' })
    expect(wrong.status).toBe(401)
    expect((await wrong.json()).error.code).toBe('UNAUTHENTICATED')

    const res = await post('/api/v1/auth/login', { email: email.toUpperCase(), password: 'password123' })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.user.id).toBe(userId)
  })

  it('protects /api/v1/users/me with bearer auth', async () => {
    const unauthorized = await app.request('/api/v1/users/me')
    expect(unauthorized.status).toBe(401)
    expect((await unauthorized.json()).error.code).toBe('UNAUTHENTICATED')

    const invalid = await app.request('/api/v1/users/me', {
      headers: { Authorization: 'Bearer invalid-token' },
    })
    expect(invalid.status).toBe(401)

    const res = await app.request('/api/v1/users/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(res.status).toBe(200)
    expect((await res.json()).data).toEqual({ id: userId, email })
  })

  it('rotates refresh tokens and rejects reuse after refresh/logout', async () => {
    const refreshed = await post('/api/v1/auth/refresh', { refresh_token: refreshToken })
    expect(refreshed.status).toBe(200)
    const refreshedBody = await refreshed.json()
    expect(refreshedBody.data.refresh_token).not.toBe(refreshToken)

    const reused = await post('/api/v1/auth/refresh', { refresh_token: refreshToken })
    expect(reused.status).toBe(401)

    const newRefreshToken = refreshedBody.data.refresh_token
    const loggedOut = await post('/api/v1/auth/logout', { refresh_token: newRefreshToken })
    expect(loggedOut.status).toBe(200)
    expect((await loggedOut.json()).data.success).toBe(true)

    const afterLogout = await post('/api/v1/auth/refresh', { refresh_token: newRefreshToken })
    expect(afterLogout.status).toBe(401)
  })
})
