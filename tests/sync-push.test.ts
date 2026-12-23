import 'dotenv/config'
import { and, eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/create-app.js'
import { loadEnv, type Env } from '../src/config/env.js'
import { createDatabase } from '../src/infrastructure/database/client.js'
import {
  accounts,
  syncChanges,
  transactions,
  users,
} from '../src/infrastructure/database/schema/index.js'
import { signAccessToken } from '../src/modules/auth/tokens.js'

const dbReady = Boolean(
  process.env.DATABASE_URL &&
    process.env.AUTH_JWT_SECRET &&
    process.env.AUTH_JWT_ISSUER &&
    process.env.AUTH_JWT_AUDIENCE,
)
const suite = dbReady ? describe : describe.skip

suite('sync push', () => {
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
        authSubject: `sync-test-1-${suffix}@example.com`,
        email: `sync-test-1-${suffix}@example.com`,
        passwordHash: 'not-used',
      })
      .returning({ id: users.id })
    const [u2] = await db
      .insert(users)
      .values({
        authSubject: `sync-test-2-${suffix}@example.com`,
        email: `sync-test-2-${suffix}@example.com`,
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

  const push = (body: unknown, options: { token?: string; key?: string } = {}) =>
    app.request('/api/v1/sync/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        ...(options.key ? { 'Idempotency-Key': options.key } : {}),
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })

  const operation = (overrides: Record<string, unknown> = {}) => ({
    operation_id: crypto.randomUUID(),
    entity_type: 'account',
    entity_id: crypto.randomUUID(),
    operation: 'upsert',
    base_revision: 0,
    ...overrides,
  })

  it('requires auth, Idempotency-Key, and valid batch envelope', async () => {
    const unauth = await push({ schema_version: 1, operations: [operation()] })
    expect(unauth.status).toBe(401)

    const missingKey = await push(
      { schema_version: 1, operations: [operation()] },
      { token: token1 },
    )
    expect(missingKey.status).toBe(400)

    const malformed = await push('{bad', { token: token1, key: crypto.randomUUID() })
    expect(malformed.status).toBe(400)

    const tooMany = { schema_version: 1, operations: Array.from({ length: 101 }, () => operation()) }
    const oversized = await push(tooMany, { token: token1, key: crypto.randomUUID() })
    expect(oversized.status).toBe(400)

    const wrongVersion = await push(
      { schema_version: 2, operations: [operation()] },
      { token: token1, key: crypto.randomUUID() },
    )
    expect(wrongVersion.status).toBe(400)
  })

  it('applies upsert, makes idempotent replay safe, and rejects key reuse', async () => {
    const accountId = crypto.randomUUID()
    const key = crypto.randomUUID()
    const body = {
      schema_version: 1,
      operations: [
        operation({
          entity_type: 'account',
          entity_id: accountId,
          payload: { name: 'Cash', account_type: 'CASH', initial_balance: 100000 },
        }),
      ],
    }

    const first = await push(body, { token: token1, key })
    expect(first.status).toBe(200)
    const firstBody = await first.json()
    expect(firstBody.data.results[0]).toMatchObject({ status: 'applied', revision: 1 })

    const replay = await push(body, { token: token1, key })
    expect(replay.status).toBe(200)
    expect((await replay.json()).data.results[0]).toMatchObject({ status: 'applied', revision: 1 })

    const [row] = await db.select().from(accounts).where(eq(accounts.id, accountId))
    expect(row.revision).toBe(1)
    expect(row.userId).toBe(user1Id)

    const changedBody = {
      schema_version: 1,
      operations: [
        operation({
          entity_type: 'account',
          entity_id: accountId,
          payload: { name: 'Bank', account_type: 'CASH', initial_balance: 100000 },
        }),
      ],
    }
    const reused = await push(changedBody, { token: token1, key })
    expect(reused.status).toBe(409)
    expect((await reused.json()).error.code).toBe('IDEMPOTENCY_KEY_REUSED')
  })

  it('detects revision conflicts, applies updates, and propagates tombstones', async () => {
    const accountId = crypto.randomUUID()
    const createAccount = await push(
      {
        schema_version: 1,
        operations: [
          operation({
            entity_type: 'account',
            entity_id: accountId,
            payload: { name: 'Wallet', account_type: 'CASH' },
          }),
        ],
      },
      { token: token1, key: crypto.randomUUID() },
    )
    expect(createAccount.status).toBe(200)

    const txId = crypto.randomUUID()
    const txPayload = {
      account_id: accountId,
      type: 'EXPENSE',
      amount: 25000,
      transaction_date: '2026-12-22T10:00:00Z',
    }
    const createTx = await push(
      {
        schema_version: 1,
        operations: [
          operation({
            entity_type: 'transaction',
            entity_id: txId,
            payload: txPayload,
          }),
        ],
      },
      { token: token1, key: crypto.randomUUID() },
    )
    expect((await createTx.json()).data.results[0]).toMatchObject({ status: 'applied', revision: 1 })

    const staleUpdate = await push(
      {
        schema_version: 1,
        operations: [
          operation({
            operation: 'update',
            entity_type: 'transaction',
            entity_id: txId,
            base_revision: 0,
            payload: { ...txPayload, amount: 30000 },
          }),
        ],
      },
      { token: token1, key: crypto.randomUUID() },
    )
    expect((await staleUpdate.json()).data.results[0]).toMatchObject({
      status: 'conflict',
      current_revision: 1,
    })

    const update = await push(
      {
        schema_version: 1,
        operations: [
          operation({
            operation: 'update',
            entity_type: 'transaction',
            entity_id: txId,
            base_revision: 1,
            payload: { ...txPayload, amount: 30000 },
          }),
        ],
      },
      { token: token1, key: crypto.randomUUID() },
    )
    expect((await update.json()).data.results[0]).toMatchObject({ status: 'applied', revision: 2 })

    const del = await push(
      {
        schema_version: 1,
        operations: [
          operation({
            operation: 'delete',
            entity_type: 'transaction',
            entity_id: txId,
            base_revision: 2,
            payload: null,
          }),
        ],
      },
      { token: token1, key: crypto.randomUUID() },
    )
    expect((await del.json()).data.results[0]).toMatchObject({ status: 'applied', revision: 3 })

    const [txRow] = await db.select().from(transactions).where(eq(transactions.id, txId))
    expect(txRow.amount).toBe(30000)
    expect(txRow.deletedAt).not.toBeNull()

    const changes = await db
      .select()
      .from(syncChanges)
      .where(and(eq(syncChanges.entityId, txId), eq(syncChanges.userId, user1Id)))
    expect(changes.map((change) => change.operation)).toEqual(['upsert', 'upsert', 'delete'])
    expect(changes.map((change) => change.revision)).toEqual([1, 2, 3])
  })

  it('rejects invalid payloads and non-owned or missing entities without partial corruption', async () => {
    const accountId = crypto.randomUUID()
    await push(
      {
        schema_version: 1,
        operations: [
          operation({
            entity_type: 'account',
            entity_id: accountId,
            payload: { name: 'Mine', account_type: 'CASH' },
          }),
        ],
      },
      { token: token1, key: crypto.randomUUID() },
    )

    const mixed = await push(
      {
        schema_version: 1,
        operations: [
          operation({
            entity_type: 'transaction',
            payload: { account_id: accountId, type: 'EXPENSE', amount: 'not-a-number' },
          }),
          operation({
            entity_type: 'pocket',
            payload: { name: 'Emergency' },
          }),
        ],
      },
      { token: token1, key: crypto.randomUUID() },
    )
    const mixedBody = await mixed.json()
    expect(mixedBody.data.results[0]).toMatchObject({
      status: 'rejected',
      error: { code: 'VALIDATION_ERROR' },
    })
    expect(mixedBody.data.results[1]).toMatchObject({ status: 'applied', revision: 1 })

    const crossUser = await push(
      {
        schema_version: 1,
        operations: [
          operation({
            entity_type: 'account',
            entity_id: accountId,
            base_revision: 1,
            payload: { name: 'Hijack', account_type: 'CASH' },
          }),
        ],
      },
      { token: token2, key: crypto.randomUUID() },
    )
    expect((await crossUser.json()).data.results[0]).toMatchObject({
      status: 'rejected',
      error: { code: 'FORBIDDEN' },
    })

    const missingUpdate = await push(
      {
        schema_version: 1,
        operations: [
          operation({
            operation: 'update',
            entity_type: 'account',
            entity_id: crypto.randomUUID(),
            base_revision: 1,
            payload: { name: 'Missing', account_type: 'CASH' },
          }),
        ],
      },
      { token: token1, key: crypto.randomUUID() },
    )
    expect((await missingUpdate.json()).data.results[0]).toMatchObject({
      status: 'rejected',
      error: { code: 'RESOURCE_NOT_FOUND' },
    })
  })
})
