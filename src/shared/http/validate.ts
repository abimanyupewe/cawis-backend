import type { Context } from 'hono'
import type { z } from 'zod'
import { AppError } from '../errors/app-error.js'

export function parseValue<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw)
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }))
    throw new AppError(400, 'VALIDATION_ERROR', 'Request payload is invalid.', details)
  }
  return result.data
}

export async function parseJsonBody<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown
  try {
    raw = await c.req.json()
  } catch {
    throw new AppError(400, 'VALIDATION_ERROR', 'Request payload is invalid.')
  }
  return parseValue(schema, raw)
}
