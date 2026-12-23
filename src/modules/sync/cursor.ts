import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Env } from '../../config/env.js'
import { AppError } from '../../shared/errors/app-error.js'

const sign = (env: Env, value: string) =>
  createHmac('sha256', env.AUTH_JWT_SECRET).update(value).digest('base64url')

export function encodeCursor(env: Env, userId: string, sequence: number): string {
  const payload = Buffer.from(`${userId}:${sequence}`).toString('base64url')
  return `${payload}.${sign(env, payload)}`
}

export function decodeCursor(env: Env, userId: string, cursor: string): number {
  const [payload, signature] = cursor.split('.')
  if (!payload || !signature) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid cursor.')
  }
  const expected = Buffer.from(sign(env, payload))
  const actual = Buffer.from(signature)
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid cursor.')
  }
  const decoded = Buffer.from(payload, 'base64url').toString('utf8')
  const separator = decoded.lastIndexOf(':')
  if (separator === -1) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid cursor.')
  }
  const cursorUserId = decoded.slice(0, separator)
  const sequence = Number(decoded.slice(separator + 1))
  if (cursorUserId !== userId || !Number.isSafeInteger(sequence) || sequence < 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid cursor.')
  }
  return sequence
}
