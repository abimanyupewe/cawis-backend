import { createHash, randomBytes } from 'node:crypto'
import { SignJWT, jwtVerify } from 'jose'
import type { Env } from '../../config/env.js'
import { AppError } from '../../shared/errors/app-error.js'

const UNIT_MS: Record<string, number> = {
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
}

export function parseDurationMs(value: string): number {
  const match = /^(\d+)([smhd])$/.exec(value.trim())
  if (!match) throw new Error(`Invalid duration: ${value}`)
  return Number(match[1]) * UNIT_MS[match[2]]
}

const secretKey = (env: Env) => new TextEncoder().encode(env.AUTH_JWT_SECRET)

export async function signAccessToken(env: Env, userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuer(env.AUTH_JWT_ISSUER)
    .setAudience(env.AUTH_JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(env.AUTH_ACCESS_TOKEN_TTL)
    .sign(secretKey(env))
}

export async function verifyAccessToken(env: Env, token: string): Promise<string> {
  try {
    const { payload } = await jwtVerify(token, secretKey(env), {
      issuer: env.AUTH_JWT_ISSUER,
      audience: env.AUTH_JWT_AUDIENCE,
      algorithms: ['HS256'],
    })
    if (!payload.sub) throw new Error('Missing subject')
    return payload.sub
  } catch {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired access token.')
  }
}

export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function refreshTokenExpiry(env: Env): Date {
  return new Date(Date.now() + parseDurationMs(env.AUTH_REFRESH_TOKEN_TTL))
}

export function accessTokenExpiresInSeconds(env: Env): number {
  return Math.floor(parseDurationMs(env.AUTH_ACCESS_TOKEN_TTL) / 1000)
}
