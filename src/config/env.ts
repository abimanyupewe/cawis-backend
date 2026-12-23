import { z } from 'zod'

const nonEmptyString = z.string().trim().min(1)

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: nonEmptyString,
  DATABASE_URL_UNPOOLED: nonEmptyString.optional(),
  CORS_ORIGINS: z.string().default(''),
  AUTH_JWT_SECRET: z.string().min(32),
  AUTH_JWT_ISSUER: nonEmptyString,
  AUTH_JWT_AUDIENCE: nonEmptyString,
  AUTH_ACCESS_TOKEN_TTL: nonEmptyString.default('15m'),
  AUTH_REFRESH_TOKEN_TTL: nonEmptyString.default('30d'),
  TEST_DATABASE_URL: z.string().optional(),
  BODY_LIMIT_BYTES: z.coerce.number().int().min(1).default(1_048_576),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(100),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60_000),
})

export type Env = z.infer<typeof envSchema>

export function loadEnv(raw: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(raw)
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.') || 'env').join(', ')
    throw new Error(`Invalid environment configuration: ${fields}`)
  }
  return result.data
}

export function getCorsOrigins(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}
