import 'dotenv/config'
import { inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/create-app.js'
import { loadEnv, type Env } from '../src/config/env.js'
import { createDatabase } from '../src/infrastructure/database/client.js'
import { users } from '../src/infrastructure/database/schema/index.js'
import { signAccessToken } from '../src/modules/auth/tokens.js'

const dbReady = Boolean(
  process.env.DATABASE_URL &&
    process.env.AUTH_JWT_SECRET &&
    process.env.AUTH_JWT_ISSUER &&
    process.env.AUTH_JWT_AUDIENCE,
)
const suite = dbReady ? describe : describe.skip

suite('sync pull', () => {
  let env: Env
  let app: ReturnType<typeof createApp>
  let pool: ReturnType<typeof createDatabase>['pool']
  let db: ReturnType<typeof createDatabase>['db']
  let user1Id: string
  let user2Id: string
  let token1: string
  let token2: string

  beforeAll(async () => {
    env = loadEnv(process.env)
    const database = createDatabase(env.DATABASE_URL)
    pool = database.pool
    db = database.db
    app = createApp(env, { db })

    const suffix = crypto.randomUUID()
    const [u1] = await db
      .insert(users)
      .values({
        authSubject: `pull-test-1-${suffix}@example.com`,
        email: `pull-test-1-${suffix}@example.com`,
        passwordHash: 'not-used',
      })
      .returning({ id: users.id })
    const [u2] = await db
      .insert(users)
      .values({
        authSubject: `pull-test-2-${suffix}@example.com`,
        email: `pull-test-2-${suffix}@example.com`,
        passwordHash: 'not-used',
      })
      .returning({ id: users.id })
    user1Id = u1.id
    user2Id = u2.id
    token1 = await signAccessToken(env, user1Id)
    token2 = await signAccessToken(env, user2Id)
  })

  afterAll(async () => {
    await db.delete(users).where(inArray(users.id, [user1Id, user2Id]))
    await pool.end()
  })

  const push = (token: string, body: unknown) =>
    app.request('/api/v1/sync/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify(body),
    })

  const pull = (token: string, params: Record<string, string | number> = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).map(([key, value]) => [key, String(value)]),
    ).toString()
    return app.request(`/api/v1/sync/changes${query ? `?${query}` : ''}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
  }

  const operation = (overrides: Record<string, unknown>) => ({
    operation_id: crypto.randomUUID(),
    entity_type: 'account',
    entity_id: crypto.randomUUID(),
    operation: 'upsert',
    base_revision: 0,
    ...overrides,
  })

  let accountId: string
  let transactionId: string

  it('requires auth and validates query parameters', async () => {
    const unauth = await app.request('/api/v1/sync/changes')
    expect(unauth.status).toBe(401)

    const badCursor = await pull(token1, { cursor: 'not-a-cursor' })
    expect(badCursor.status).toBe(400)

    const badLimit = await pull(token1, { limit: 0 })
    expect(badLimit.status).toBe(400)

    const hugeLimit = await pull(token1, { limit: 501 })
    expect(hugeLimit.status).toBe(400)
  })

  it('returns ordered changes with payloads and tombstones', async () => {
    accountId = crypto.randomUUID()
    transactionId = crypto.randomUUID()

    await push(token1, {
      schema_version: 1,
      operations: [
        operation({
          entity_type: 'account',
          entity_id: accountId,
          payload: { name: 'Cash', account_type: 'CASH', initial_balance: 50000 },
        }),
      ],
    })
    const txPayload = {
      account_id: accountId,
      type: 'EXPENSE',
      amount: 25000,
      transaction_date: '2026-12-22T10:00:00Z',
      source: 'mobile',
    }
    await push(token1, {
      schema_version: 1,
      operations: [
        operation({
          entity_type: 'transaction',
          entity_id: transactionId,
          payload: txPayload,
        }),
      ],
    })
    await push(token1, {
      schema_version: 1,
      operations: [
        operation({
          entity_type: 'transaction',
          entity_id: transactionId,
          operation: 'update',
          base_revision: 1,
          payload: { ...txPayload, amount: 30000 },
        }),
      ],
    })
    await push(token1, {
      schema_version: 1,
      operations: [
        operation({
          entity_type: 'transaction',
          entity_id: transactionId,
          operation: 'delete',
          base_revision: 2,
          payload: null,
        }),
      ],
    })

    const res = await pull(token1)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.has_more).toBe(false)
    expect(body.data.changes).toHaveLength(4)

    const [accountChange, txCreate, txUpdate, txDelete] = body.data.changes
    expect(accountChange).toMatchObject({
      entity_type: 'account',
      entity_id: accountId,
      operation: 'upsert',
      revision: 1,
      payload: { name: 'Cash', account_type: 'CASH', initial_balance: 50000 },
    })
    expect(txCreate.payload).toMatchObject({ account_id: accountId, amount: 30000 })
    expect(txUpdate.revision).toBe(2)
    expect(txUpdate.payload).toMatchObject({ account_id: accountId, amount: 30000 })
    expect(txDelete).toMatchObject({
      entity_type: 'transaction',
      entity_id: transactionId,
      operation: 'delete',
      revision: 3,
      payload: null,
    })
    expect(new Date(accountChange.changed_at).toString()).not.toBe('Invalid Date')
    expect(body.data.changes.map((c: { sequence: number }) => c.sequence)).toEqual(
      [...body.data.changes].map((c: { sequence: number }) => c.sequence).sort((a, b) => a - b),
    )
    expect(typeof body.data.next_cursor).toBe('string')
  })

  it('paginates with an opaque cursor and keeps cursor bound to user', async () => {
    const first = await pull(token1, { limit: 2 })
    const firstBody = await first.json()
    expect(firstBody.data.changes).toHaveLength(2)
    expect(firstBody.data.has_more).toBe(true)

    const second = await pull(token1, { limit: 2, cursor: firstBody.data.next_cursor })
    const secondBody = await second.json()
    expect(secondBody.data.changes).toHaveLength(2)
    expect(secondBody.data.has_more).toBe(false)
    expect(secondBody.data.changes[0].sequence).toBeGreaterThan(
      firstBody.data.changes[1].sequence,
    )

    const empty = await pull(token1, { cursor: secondBody.data.next_cursor })
    const emptyBody = await empty.json()
    expect(emptyBody.data.changes).toEqual([])
    expect(emptyBody.data.has_more).toBe(false)

    const crossUser = await pull(token2, { cursor: firstBody.data.next_cursor })
    expect(crossUser.status).toBe(400)

    const tampered = `${firstBody.data.next_cursor.slice(0, -1)}x`
    const bad = await pull(token1, { cursor: tampered })
    expect(bad.status).toBe(400)
  })

  it('isolates pulled changes per user', async () => {
    await push(token2, {
      schema_version: 1,
      operations: [
        operation({
          entity_type: 'pocket',
          payload: { name: 'User 2 Pocket' },
        }),
      ],
    })
    const res = await pull(token2)
    const body = await res.json()
    expect(body.data.changes).toHaveLength(1)
    expect(body.data.changes[0]).toMatchObject({
      entity_type: 'pocket',
      operation: 'upsert',
      payload: { name: 'User 2 Pocket' },
    })

    const user1Pull = await pull(token1)
    const user1Body = await user1Pull.json()
    expect(
      user1Body.data.changes.some((change: { entity_type: string }) => change.entity_type === 'pocket'),
    ).toBe(false)
  })
})
