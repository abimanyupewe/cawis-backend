import type { Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { errorBody } from '../errors/app-error.js'
import type { AppEnv } from '../types.js'

export function bodyLimitMiddleware(maxSize: number) {
  return bodyLimit({
    maxSize,
    onError: (c: Context<AppEnv>) =>
      c.json(
        errorBody(
          'VALIDATION_ERROR',
          'Request payload is too large.',
          c.get('requestId') ?? 'unknown',
        ),
        413,
      ),
  })
}
