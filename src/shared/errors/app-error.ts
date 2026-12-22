export type ErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'RESOURCE_NOT_FOUND'
  | 'CONFLICT'
  | 'IDEMPOTENCY_KEY_REUSED'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'

export class AppError extends Error {
  readonly status: number
  readonly code: ErrorCode
  readonly details: unknown[]

  constructor(status: number, code: ErrorCode, message: string, details: unknown[] = []) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export function errorBody(
  code: ErrorCode,
  message: string,
  requestId: string,
  details: unknown[] = [],
) {
  return {
    error: {
      code,
      message,
      request_id: requestId,
      details,
    },
  }
}
