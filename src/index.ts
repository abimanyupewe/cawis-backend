import { createApp } from './app.js'
import { loadEnv } from './config/env.js'

const app = createApp(loadEnv())

export default app
