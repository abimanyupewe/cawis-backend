import { createHash } from 'node:crypto'
import { and, asc, eq, gt } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import type { Env } from '../../config/env.js'
import type { Database } from '../../infrastructure/database/client.js'
import {
  idempotencyRecords,
  syncChanges,
} from '../../infrastructure/database/schema/index.js'
import { AppError } from '../../shared/errors/app-error.js'
import { parseValue } from '../../shared/http/validate.js'
import { requireAuth } from '../../shared/middleware/auth.js'
import type { AppEnv } from '../../shared/types.js'
import { decodeCursor, encodeCursor } from './cursor.js'
import { ENTITIES, ENTITY_TYPES, rowToPayload, type EntityType } from './entities.js'

const MAX_BATCH_SIZE = 100
// shortcut: batch atomicity is partial-success per operation; revisit if SRS picks all-or-nothing batches

const operationSchema = z.object({
  operation_id: z.string().uuid(),
  entity_type: z.enum(ENTITY_TYPES),
  entity_id: z.string().uuid(),
  operation: z.enum(['upsert', 'create', 'update', 'delete']),
  base_revision: z.number().int().min(0).default(0),
  payload: z.unknown().optional(),
})

const pushSchema = z.object({
  schema_version: z.literal(1),
  operations: z.array(operationSchema).min(1).max(MAX_BATCH_SIZE),
})

const pullQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
})

type Operation = z.infer<typeof operationSchema>

type OperationResult = {
  operation_id: string
  status: 'applied' | 'conflict' | 'rejected'
  revision?: number
  current_revision?: number
  error?: { code: string; message: string }
}

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  if ('code' in error && (error as { code?: unknown }).code === '23505') return true
  return 'cause' in error && isUniqueViolation((error as { cause?: unknown }).cause)
}

async function findEntity(db: Database | Tx, entityType: EntityType, id: string) {
  const config = ENTITIES[entityType]
  const table = config.table as any
  const [row] = await (db as any)
    .select({ id: table.id, userId: table.userId, revision: table.revision })
    .from(table)
    .where(eq(table.id, id))
    .limit(1)
  return row as { id: string; userId: string; revision: number } | undefined
}

async function insertEntity(
  tx: Tx,
  entityType: EntityType,
  id: string,
  userId: string,
  payload: Record<string, unknown>,
) {
  const config = ENTITIES[entityType]
  const now = new Date()
  const values = {
    id,
    userId,
    ...config.toColumns(payload),
    revision: 1,
    ...(config.hasUpdatedAt ? { updatedAt: now } : {}),
    deletedAt: null,
  }
  await (tx as any).insert(config.table).values(values)
}

async function updateEntity(
  tx: Tx,
  entityType: EntityType,
  id: string,
  payload: Record<string, unknown>,
  revision: number,
) {
  const config = ENTITIES[entityType]
  const table = config.table as any
  const values = {
    ...config.toColumns(payload),
    revision,
    ...(config.hasUpdatedAt ? { updatedAt: new Date() } : {}),
    deletedAt: null,
  }
  await (tx as any).update(table).set(values).where(eq(table.id, id))
}

async function tombstoneEntity(tx: Tx, entityType: EntityType, id: string, revision: number) {
  const config = ENTITIES[entityType]
  const table = config.table as any
  const now = new Date()
  await (tx as any)
    .update(table)
    .set({
      revision,
      deletedAt: now,
      ...(config.hasUpdatedAt ? { updatedAt: now } : {}),
    })
    .where(eq(table.id, id))
}

async function processOperation(
  tx: Tx,
  userId: string,
  op: Operation,
): Promise<OperationResult> {
  const result = (status: OperationResult['status'], extra: Partial<OperationResult> = {}) => ({
    operation_id: op.operation_id,
    status,
    ...extra,
  })

  const config = ENTITIES[op.entity_type]
  const existing = await findEntity(tx, op.entity_type, op.entity_id)

  if (existing && existing.userId !== userId) {
    return result('rejected', { error: { code: 'FORBIDDEN', message: 'Entity is not owned by user.' } })
  }

  if (op.operation === 'delete') {
    if (!existing) {
      return result('rejected', {
        error: { code: 'RESOURCE_NOT_FOUND', message: 'Entity not found.' },
      })
    }
    if (existing.revision !== op.base_revision) {
      return result('conflict', { current_revision: existing.revision })
    }
    const nextRevision = existing.revision + 1
    await tombstoneEntity(tx, op.entity_type, op.entity_id, nextRevision)
    await tx.insert(syncChanges).values({
      userId,
      entityType: op.entity_type,
      entityId: op.entity_id,
      operation: 'delete',
      revision: nextRevision,
    })
    return result('applied', { revision: nextRevision })
  }

  const payloadResult = config.schema.safeParse(op.payload)
  if (!payloadResult.success) {
    return result('rejected', {
      error: { code: 'VALIDATION_ERROR', message: 'Invalid entity payload.' },
    })
  }
  const payload = payloadResult.data

  if (!existing) {
    if (op.operation === 'update') {
      return result('rejected', {
        error: { code: 'RESOURCE_NOT_FOUND', message: 'Entity not found.' },
      })
    }
    if (op.base_revision !== 0) {
      return result('conflict', { current_revision: 0 })
    }
    await insertEntity(tx, op.entity_type, op.entity_id, userId, payload)
  } else {
    if (op.operation === 'create') {
      return result('conflict', { current_revision: existing.revision })
    }
    if (existing.revision !== op.base_revision) {
      return result('conflict', { current_revision: existing.revision })
    }
    await updateEntity(tx, op.entity_type, op.entity_id, payload, existing.revision + 1)
  }

  const revision = existing ? existing.revision + 1 : 1
  await tx.insert(syncChanges).values({
    userId,
    entityType: op.entity_type,
    entityId: op.entity_id,
    operation: 'upsert',
    revision,
  })
  return result('applied', { revision })
}

export function createSyncRoutes(db: Database, env: Env) {
  const routes = new Hono<AppEnv>()
  routes.use('*', requireAuth(env))

  routes.post('/push', async (c) => {
    const idempotencyKey = c.req.header('Idempotency-Key')?.trim()
    if (!idempotencyKey || idempotencyKey.length > 255) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Idempotency-Key header is required.')
    }
    const userId = c.get('userId')

    let rawText: string
    try {
      rawText = await c.req.text()
    } catch {
      throw new AppError(400, 'VALIDATION_ERROR', 'Request payload is invalid.')
    }
    let rawJson: unknown
    try {
      rawJson = JSON.parse(rawText)
    } catch {
      throw new AppError(400, 'VALIDATION_ERROR', 'Request payload is invalid.')
    }
    const body = parseValue(pushSchema, rawJson)
    const requestHash = createHash('sha256').update(rawText).digest('hex')

    const [existingKey] = await db
      .select()
      .from(idempotencyRecords)
      .where(
        and(
          eq(idempotencyRecords.userId, userId),
          eq(idempotencyRecords.idempotencyKey, idempotencyKey),
        ),
      )
      .limit(1)

    if (existingKey) {
      if (existingKey.requestHash !== requestHash) {
        throw new AppError(
          409,
          'IDEMPOTENCY_KEY_REUSED',
          'Idempotency-Key was already used with a different payload.',
        )
      }
      return c.json(existingKey.responseBody, existingKey.responseStatus as 200)
    }

    let results: OperationResult[]
    const responseBody = { data: { results: [] as OperationResult[] }, meta: {} as { request_id: string } }
    try {
      results = await db.transaction(async (tx) => {
        const txResults: OperationResult[] = []
        for (const op of body.operations) {
          txResults.push(await processOperation(tx, userId, op))
        }
        responseBody.data.results = txResults
        responseBody.meta = { request_id: c.get('requestId') }
        await tx.insert(idempotencyRecords).values({
          userId,
          idempotencyKey,
          requestHash,
          responseStatus: 200,
          responseBody,
        })
        return txResults
      })
    } catch (error) {
      if (isUniqueViolation(error)) {
        const [raced] = await db
          .select()
          .from(idempotencyRecords)
          .where(
            and(
              eq(idempotencyRecords.userId, userId),
              eq(idempotencyRecords.idempotencyKey, idempotencyKey),
            ),
          )
          .limit(1)
        if (raced && raced.requestHash === requestHash) {
          return c.json(raced.responseBody, raced.responseStatus as 200)
        }
        throw new AppError(
          409,
          'IDEMPOTENCY_KEY_REUSED',
          'Idempotency-Key was already used with a different payload.',
        )
      }
      throw error
    }

    return c.json({ data: { results }, meta: { request_id: c.get('requestId') } })
  })

  routes.get('/changes', async (c) => {
    const query = parseValue(pullQuerySchema, c.req.query())
    const userId = c.get('userId')
    const afterSequence = query.cursor ? decodeCursor(env, userId, query.cursor) : 0

    const rows = await db
      .select()
      .from(syncChanges)
      .where(and(eq(syncChanges.userId, userId), gt(syncChanges.sequence, afterSequence)))
      .orderBy(asc(syncChanges.sequence))
      .limit(query.limit + 1)

    const hasMore = rows.length > query.limit
    const page = hasMore ? rows.slice(0, query.limit) : rows
    const rowCache = new Map<string, Record<string, unknown> | null>()

    const changes = []
    for (const row of page) {
      let payload: Record<string, unknown> | null = null
      if (row.operation !== 'delete') {
        const cacheKey = `${row.entityType}:${row.entityId}`
        if (!rowCache.has(cacheKey)) {
          const config = ENTITIES[row.entityType as EntityType]
          const table = config?.table as any
          if (!table) {
            rowCache.set(cacheKey, null)
          } else {
            const [entity] = await (db as any)
              .select()
              .from(table)
              .where(eq(table.id, row.entityId))
              .limit(1)
            rowCache.set(cacheKey, entity ?? null)
          }
        }
        const entity = rowCache.get(cacheKey)
        payload = entity ? rowToPayload(entity) : null
      }
      changes.push({
        sequence: row.sequence,
        entity_type: row.entityType,
        entity_id: row.entityId,
        operation: row.operation,
        revision: row.revision,
        payload,
        changed_at: row.changedAt,
      })
    }

    const lastSequence = page.length > 0 ? page[page.length - 1].sequence : afterSequence
    return c.json({
      data: {
        changes,
        next_cursor: encodeCursor(env, userId, lastSequence),
        has_more: hasMore,
      },
      meta: { request_id: c.get('requestId') },
    })
  })

  return routes
}
