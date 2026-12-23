import { describe, expect, it } from 'vitest'
import { createApp } from '../src/create-app.js'
import { loadEnv } from '../src/config/env.js'
import { AppError, errorBody } from '../src/shared/errors/app-error.js'

const baseEnv = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/test',
  CORS_ORIGINS: 'http://localhost:3000,https://app.example.com',
  AUTH_JWT_SECRET: 'test-secret-with-at-least-32-characters',
  AUTH_JWT_ISSUER: 'cawis-backend',
  AUTH_JWT_AUDIENCE: 'cawis-mobile',
}

describe('environment validation', () => {
  it('parses valid env and applies defaults', () => {
    const env = loadEnv(baseEnv)
    expect(env.PORT).toBe(3000)
    expect(env.AUTH_ACCESS_TOKEN_TTL).toBe('15m')
    expect(env.AUTH_REFRESH_TOKEN_TTL).toBe('30d')
  })

  it('fails fast and names missing fields without leaking values', () => {
    expect(() => loadEnv({ NODE_ENV: 'test' })).toThrow(/Invalid environment configuration/)
    expect(() => loadEnv({ ...baseEnv, AUTH_JWT_SECRET: 'short' })).toThrow(/AUTH_JWT_SECRET/)
    expect(() => loadEnv({ ...baseEnv, AUTH_JWT_SECRET: 'short' })).not.toThrow(/short/)
  })
})

describe('HTTP foundation', () => {
  const app = createApp(loadEnv(baseEnv))

  it('serves public health check with request id meta', async () => {
    const res = await app.request('/health')
    expect(res.status).toBe(200)
    expect(res.headers.get('x-request-id')).toMatch(/^req_/)
    const body = await res.json()
    expect(body).toMatchObject({ data: { status: 'ok' } })
    expect(body.meta.request_id).toBe(res.headers.get('x-request-id'))
  })

  it('echoes a valid incoming request id', async () => {
    const res = await app.request('/health', { headers: { 'X-Request-Id': 'client-req-123' } })
    expect(res.headers.get('x-request-id')).toBe('client-req-123')
  })

  it('returns standard error envelope for unknown routes', async () => {
    const res = await app.request('/missing')
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body).toEqual({
      error: {
        code: 'RESOURCE_NOT_FOUND',
        message: 'Resource not found.',
        request_id: res.headers.get('x-request-id'),
        details: [],
      },
    })
  })

  it('allows configured CORS origin and rejects unconfigured ones', async () => {
    const ok = await app.request('/health', { headers: { Origin: 'http://localhost:3000' } })
    expect(ok.headers.get('access-control-allow-origin')).toBe('http://localhost:3000')
    const denied = await app.request('/health', { headers: { Origin: 'http://evil.example' } })
    expect(denied.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('serves OpenAPI JSON and Scalar docs', async () => {
    const spec = await app.request('/openapi.json')
    expect(spec.status).toBe(200)
    const body = await spec.json()
    expect(body.openapi).toBe('3.0.3')
    expect(body.paths['/api/v1/sync/push']).toBeDefined()

    const docs = await app.request('/docs')
    expect(docs.status).toBe(200)
    expect(docs.headers.get('content-type')).toContain('text/html')
    expect(await docs.text()).toContain('scalar')
  })

  it('formats AppError and errorBody correctly', () => {
    const error = new AppError(409, 'CONFLICT', 'Revision conflict.', [{ entity_id: '1' }])
    expect(error.status).toBe(409)
    expect(error.code).toBe('CONFLICT')
    expect(errorBody('CONFLICT', 'Revision conflict.', 'req_1', error.details)).toEqual({
      error: {
        code: 'CONFLICT',
        message: 'Revision conflict.',
        request_id: 'req_1',
        details: [{ entity_id: '1' }],
      },
    })
  })
})
