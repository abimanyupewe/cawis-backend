import { bigint, boolean, date, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { users } from './auth.js'

const money = (name: string) => bigint(name, { mode: 'number' })
const revision = () => bigint('revision', { mode: 'number' }).notNull().default(0)

export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    accountType: text('account_type').notNull(),
    provider: text('provider'),
    initialBalance: money('initial_balance').notNull().default(0),
    revision: revision(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('accounts_user_updated_idx').on(t.userId, t.updatedAt),
    index('accounts_user_deleted_idx').on(t.userId, t.deletedAt),
  ],
)

export const categories = pgTable(
  'categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: text('type').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    revision: revision(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('categories_user_updated_idx').on(t.userId, t.updatedAt),
    index('categories_user_deleted_idx').on(t.userId, t.deletedAt),
  ],
)

export const transferGroups = pgTable(
  'transfer_groups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sourceAccountId: uuid('source_account_id')
      .notNull()
      .references(() => accounts.id),
    destinationAccountId: uuid('destination_account_id')
      .notNull()
      .references(() => accounts.id),
    amount: money('amount').notNull(),
    transferDate: timestamp('transfer_date', { withTimezone: true }).notNull(),
    note: text('note'),
    revision: revision(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('transfer_groups_user_updated_idx').on(t.userId, t.updatedAt),
    index('transfer_groups_user_deleted_idx').on(t.userId, t.deletedAt),
  ],
)

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id),
    categoryId: uuid('category_id').references(() => categories.id),
    type: text('type').notNull(),
    amount: money('amount').notNull(),
    description: text('description'),
    transactionDate: timestamp('transaction_date', { withTimezone: true }).notNull(),
    source: text('source').notNull(),
    revision: revision(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('transactions_user_updated_idx').on(t.userId, t.updatedAt),
    index('transactions_user_date_idx').on(t.userId, t.transactionDate),
    index('transactions_user_account_date_idx').on(t.userId, t.accountId, t.transactionDate),
    index('transactions_user_category_date_idx').on(t.userId, t.categoryId, t.transactionDate),
    index('transactions_user_deleted_idx').on(t.userId, t.deletedAt),
  ],
)

export const pockets = pgTable(
  'pockets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    status: text('status').notNull(),
    revision: revision(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('pockets_user_updated_idx').on(t.userId, t.updatedAt),
    index('pockets_user_deleted_idx').on(t.userId, t.deletedAt),
  ],
)

export const pocketTransactions = pgTable(
  'pocket_transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    pocketId: uuid('pocket_id')
      .notNull()
      .references(() => pockets.id),
    type: text('type').notNull(),
    amount: money('amount').notNull(),
    referenceId: uuid('reference_id'),
    revision: revision(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('pocket_transactions_user_created_idx').on(t.userId, t.createdAt),
    index('pocket_transactions_user_deleted_idx').on(t.userId, t.deletedAt),
  ],
)

export const budgets = pgTable(
  'budgets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id),
    name: text('name'),
    amount: money('amount').notNull(),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    revision: revision(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('budgets_user_updated_idx').on(t.userId, t.updatedAt),
    index('budgets_user_deleted_idx').on(t.userId, t.deletedAt),
  ],
)

export const financialGoals = pgTable(
  'financial_goals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    pocketId: uuid('pocket_id').references(() => pockets.id),
    name: text('name').notNull(),
    description: text('description'),
    targetAmount: money('target_amount').notNull(),
    deadline: date('deadline'),
    status: text('status').notNull(),
    revision: revision(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('financial_goals_user_updated_idx').on(t.userId, t.updatedAt),
    index('financial_goals_user_deleted_idx').on(t.userId, t.deletedAt),
  ],
)

export const goalContributions = pgTable(
  'goal_contributions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    goalId: uuid('goal_id')
      .notNull()
      .references(() => financialGoals.id),
    amount: money('amount').notNull(),
    referenceId: uuid('reference_id'),
    revision: revision(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('goal_contributions_user_created_idx').on(t.userId, t.createdAt),
    index('goal_contributions_user_deleted_idx').on(t.userId, t.deletedAt),
  ],
)
