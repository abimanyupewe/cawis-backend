import { Scalar } from '@scalar/hono-api-reference'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { secureHeaders } from 'hono/secure-headers'
import type { Env } from './config/env.js'
import { getCorsOrigins } from './config/env.js'
import { openApiDocument } from './docs/openapi.js'
import { createDatabase, type Database } from './infrastructure/database/client.js'
import { createAuthRoutes } from './modules/auth/routes.js'
import { createSyncRoutes } from './modules/sync/routes.js'
import { createUsersRoutes } from './modules/users/routes.js'
import { AppError, errorBody } from './shared/errors/app-error.js'
import { bodyLimitMiddleware } from './shared/middleware/body-limit.js'
import { requestIdMiddleware } from './shared/middleware/request-id.js'
import { corsMiddleware } from './shared/middleware/cors.js'
import { loggerMiddleware } from './shared/middleware/logger.js'
import { rateLimitMiddleware } from './shared/middleware/rate-limit.js'
import type { AppEnv } from './shared/types.js'

export function createApp(env: Env, deps: { db?: Database } = {}) {
  const db = deps.db ?? createDatabase(env.DATABASE_URL).db
  const app = new Hono<AppEnv>()

  app.use('*', requestIdMiddleware)
  app.use('*', loggerMiddleware(env.NODE_ENV !== 'test'))
  app.use('*', secureHeaders())
  app.use('*', bodyLimitMiddleware(env.BODY_LIMIT_BYTES))
  app.use('*', corsMiddleware(getCorsOrigins(env.CORS_ORIGINS)))
  app.use(
    '/api/v1/*',
    rateLimitMiddleware({ limit: env.RATE_LIMIT_MAX, windowMs: env.RATE_LIMIT_WINDOW_MS }),
  )

  app.get('/health', (c) =>
    c.json({
      data: { status: 'ok' },
      meta: { request_id: c.get('requestId') },
    }),
  )

  app.route('/api/v1/auth', createAuthRoutes(db, env))
  app.route('/api/v1/users', createUsersRoutes(db, env))
  app.route('/api/v1/sync', createSyncRoutes(db, env))

  app.get('/openapi.json', (c) => c.json(openApiDocument))
  app.get('/docs', Scalar({ url: '/openapi.json' }))

  app.notFound((c) =>
    c.json(
      errorBody('RESOURCE_NOT_FOUND', 'Resource not found.', c.get('requestId') ?? 'unknown'),
      404,
    ),
  )

  app.onError((err, c) => {
    const requestId = c.get('requestId') ?? 'unknown'
    if (err instanceof AppError) {
      return c.json(errorBody(err.code, err.message, requestId, err.details), err.status as 400)
    }
    if (err instanceof HTTPException) {
      return c.json(
        errorBody('INTERNAL_ERROR', err.message || 'Request failed.', requestId),
        err.status as 400,
      )
    }
    console.error('Unhandled error', { request_id: requestId, name: err.name })
    return c.json(errorBody('INTERNAL_ERROR', 'Internal server error.', requestId), 500)
  })

  return app
}
