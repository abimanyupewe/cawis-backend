import type { Hono } from 'hono'
import { createApp } from './create-app.js'
import { loadEnv } from './config/env.js'
import type { AppEnv } from './shared/types.js'

const app: Hono<AppEnv> = createApp(loadEnv())

export default app
