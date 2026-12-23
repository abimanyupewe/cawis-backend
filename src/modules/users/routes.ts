import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import type { Env } from '../../config/env.js'
import type { Database } from '../../infrastructure/database/client.js'
import { users } from '../../infrastructure/database/schema/index.js'
import { AppError } from '../../shared/errors/app-error.js'
import { requireAuth } from '../../shared/middleware/auth.js'
import type { AppEnv } from '../../shared/types.js'

export function createUsersRoutes(db: Database, env: Env) {
  const routes = new Hono<AppEnv>()
  routes.use('*', requireAuth(env))

  routes.get('/me', async (c) => {
    const [user] = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.id, c.get('userId')))
      .limit(1)
    if (!user) {
      throw new AppError(404, 'RESOURCE_NOT_FOUND', 'User not found.')
    }
    return c.json({ data: user, meta: { request_id: c.get('requestId') } })
  })

  return routes
}
