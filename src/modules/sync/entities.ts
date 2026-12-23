import { z } from 'zod'
import {
  accounts,
  budgets,
  categories,
  financialGoals,
  goalContributions,
  pocketTransactions,
  pockets,
  transactions,
  transferGroups,
} from '../../infrastructure/database/schema/index.js'

const uuid = z.string().uuid()
const nonEmpty = z.string().trim().min(1)
const nullableString = z.string().nullable().optional()
const nullableUuid = uuid.nullable().optional()
const datetime = z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid datetime')
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date')

const accountSchema = z.object({
  name: nonEmpty,
  account_type: nonEmpty,
  provider: nullableString,
  initial_balance: z.number().int().default(0),
})
const categorySchema = z.object({
  name: nonEmpty,
  type: nonEmpty,
  is_default: z.boolean().default(false),
})
const transferGroupSchema = z.object({
  source_account_id: uuid,
  destination_account_id: uuid,
  amount: z.number().int(),
  transfer_date: datetime,
  note: nullableString,
})
const transactionSchema = z.object({
  account_id: uuid,
  category_id: nullableUuid,
  type: nonEmpty,
  amount: z.number().int(),
  description: nullableString,
  transaction_date: datetime,
  source: nonEmpty.default('mobile'),
})
const pocketSchema = z.object({
  name: nonEmpty,
  description: nullableString,
  status: nonEmpty.default('active'),
})
const pocketTransactionSchema = z.object({
  pocket_id: uuid,
  type: nonEmpty,
  amount: z.number().int(),
  reference_id: nullableUuid,
})
const budgetSchema = z.object({
  category_id: uuid,
  name: nullableString,
  amount: z.number().int(),
  start_date: dateOnly,
  end_date: dateOnly,
})
const financialGoalSchema = z.object({
  pocket_id: nullableUuid,
  name: nonEmpty,
  description: nullableString,
  target_amount: z.number().int(),
  deadline: dateOnly.nullable().optional(),
  status: nonEmpty.default('active'),
})
const goalContributionSchema = z.object({
  goal_id: uuid,
  amount: z.number().int(),
  reference_id: nullableUuid,
})

type EntityConfig = {
  schema: z.ZodType<Record<string, unknown>>
  table: unknown
  hasUpdatedAt: boolean
  toColumns: (payload: Record<string, unknown>) => Record<string, unknown>
}

const INTERNAL_COLUMNS = new Set(['id', 'userId', 'revision', 'createdAt', 'updatedAt', 'deletedAt'])

export function rowToPayload(row: Record<string, unknown>): Record<string, unknown> {
  const payload: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) {
    if (INTERNAL_COLUMNS.has(key)) continue
    const snake = key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)
    payload[snake] = value
  }
  return payload
}

const asDate = (value: unknown) => new Date(value as string)

export const ENTITIES = {
  account: {
    schema: accountSchema,
    table: accounts,
    hasUpdatedAt: true,
    toColumns: (p) => ({
      name: p.name,
      accountType: p.account_type,
      provider: p.provider ?? null,
      initialBalance: p.initial_balance,
    }),
  },
  category: {
    schema: categorySchema,
    table: categories,
    hasUpdatedAt: true,
    toColumns: (p) => ({
      name: p.name,
      type: p.type,
      isDefault: p.is_default,
    }),
  },
  transfer_group: {
    schema: transferGroupSchema,
    table: transferGroups,
    hasUpdatedAt: true,
    toColumns: (p) => ({
      sourceAccountId: p.source_account_id,
      destinationAccountId: p.destination_account_id,
      amount: p.amount,
      transferDate: asDate(p.transfer_date),
      note: p.note ?? null,
    }),
  },
  transaction: {
    schema: transactionSchema,
    table: transactions,
    hasUpdatedAt: true,
    toColumns: (p) => ({
      accountId: p.account_id,
      categoryId: p.category_id ?? null,
      type: p.type,
      amount: p.amount,
      description: p.description ?? null,
      transactionDate: asDate(p.transaction_date),
      source: p.source,
    }),
  },
  pocket: {
    schema: pocketSchema,
    table: pockets,
    hasUpdatedAt: true,
    toColumns: (p) => ({
      name: p.name,
      description: p.description ?? null,
      status: p.status,
    }),
  },
  pocket_transaction: {
    schema: pocketTransactionSchema,
    table: pocketTransactions,
    hasUpdatedAt: false,
    toColumns: (p) => ({
      pocketId: p.pocket_id,
      type: p.type,
      amount: p.amount,
      referenceId: p.reference_id ?? null,
    }),
  },
  budget: {
    schema: budgetSchema,
    table: budgets,
    hasUpdatedAt: true,
    toColumns: (p) => ({
      categoryId: p.category_id,
      name: p.name ?? null,
      amount: p.amount,
      startDate: p.start_date,
      endDate: p.end_date,
    }),
  },
  financial_goal: {
    schema: financialGoalSchema,
    table: financialGoals,
    hasUpdatedAt: true,
    toColumns: (p) => ({
      pocketId: p.pocket_id ?? null,
      name: p.name,
      description: p.description ?? null,
      targetAmount: p.target_amount,
      deadline: p.deadline ?? null,
      status: p.status,
    }),
  },
  goal_contribution: {
    schema: goalContributionSchema,
    table: goalContributions,
    hasUpdatedAt: false,
    toColumns: (p) => ({
      goalId: p.goal_id,
      amount: p.amount,
      referenceId: p.reference_id ?? null,
    }),
  },
} satisfies Record<string, EntityConfig>

export type EntityType = keyof typeof ENTITIES
export const ENTITY_TYPES = Object.keys(ENTITIES) as [EntityType, ...EntityType[]]
