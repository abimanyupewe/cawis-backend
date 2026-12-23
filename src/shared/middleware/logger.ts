import type { MiddlewareHandler } from 'hono'
import type { AppEnv } from '../types.js'

export function loggerMiddleware(enabled: boolean): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const startedAt = performance.now()
    try {
      await next()
    } finally {
      if (enabled) {
        console.log(
          JSON.stringify({
            level: 'info',
            request_id: c.get('requestId'),
            method: c.req.method,
            path: c.req.path,
            status: c.res?.status ?? 500,
            duration_ms: Math.round(performance.now() - startedAt),
          }),
        )
      }
    }
  }
}
