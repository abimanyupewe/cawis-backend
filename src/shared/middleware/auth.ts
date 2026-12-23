import type { MiddlewareHandler } from 'hono'
import type { Env } from '../../config/env.js'
import { verifyAccessToken } from '../../modules/auth/tokens.js'
import { AppError } from '../errors/app-error.js'
import type { AppEnv } from '../types.js'

export function requireAuth(env: Env): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const header = c.req.header('Authorization')
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : ''
    if (!token) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.')
    }
    const userId = await verifyAccessToken(env, token)
    c.set('userId', userId)
    await next()
  }
}
