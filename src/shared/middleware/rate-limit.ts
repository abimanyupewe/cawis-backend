import type { MiddlewareHandler } from 'hono'
import { errorBody } from '../errors/app-error.js'
import type { AppEnv } from '../types.js'

type Options = {
  limit: number
  windowMs: number
}

// shortcut: in-memory per-instance counter, replace with shared store (Redis/Upstash) when deploying multi-instance traffic
export function rateLimitMiddleware({ limit, windowMs }: Options): MiddlewareHandler<AppEnv> {
  const hits = new Map<string, { count: number; resetAt: number }>()

  return async (c, next) => {
    if (c.req.method === 'OPTIONS') return next()

    const now = Date.now()
    if (hits.size > 1000) {
      for (const [key, entry] of hits) {
        if (entry.resetAt <= now) hits.delete(key)
      }
    }

    const ip =
      c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
      c.req.header('x-real-ip') ||
      'unknown'
    let entry = hits.get(ip)
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs }
      hits.set(ip, entry)
    }
    entry.count += 1

    if (entry.count > limit) {
      c.header('Retry-After', String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))))
      return c.json(
        errorBody('RATE_LIMITED', 'Too many requests.', c.get('requestId') ?? 'unknown'),
        429,
      )
    }
    await next()
  }
}
