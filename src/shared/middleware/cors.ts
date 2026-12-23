import { cors } from 'hono/cors'

export function corsMiddleware(allowedOrigins: string[]) {
  return cors({
    origin: (origin) => {
      if (allowedOrigins.includes('*')) return '*'
      return allowedOrigins.includes(origin) ? origin : undefined
    },
    allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
  })
}
