import { Pool, neonConfig } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-serverless'
import ws from 'ws'
import * as schema from './schema/index.js'

neonConfig.webSocketConstructor = ws

export function createDatabase(connectionString: string) {
  const pool = new Pool({ connectionString })
  const db = drizzle({ client: pool, schema })
  return { db, pool }
}

export type Database = ReturnType<typeof createDatabase>['db']
