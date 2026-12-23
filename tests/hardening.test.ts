import { describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/create-app.js'
import { loadEnv } from '../src/config/env.js'

const baseEnv = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/test',
  CORS_ORIGINS: 'http://localhost:3000',
  AUTH_JWT_SECRET: 'test-secret-with-at-least-32-characters',
  AUTH_JWT_ISSUER: 'cawis-backend',
  AUTH_JWT_AUDIENCE: 'cawis-mobile',
}

describe('http hardening', () => {
  it('adds security headers by default', async () => {
    const app = createApp(loadEnv(baseEnv))
    const res = await app.request('/health')
    expect(res.status).toBe(200)
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
  })

  it('rejects oversized request bodies with the standard error envelope', async () => {
    const app = createApp(loadEnv({ ...baseEnv, BODY_LIMIT_BYTES: '256' }))
    const res = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@example.com', password: 'x'.repeat(500) }),
    })
    expect(res.status).toBe(413)
    const body = await res.json()
    expect(body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Request payload is too large.',
      request_id: res.headers.get('x-request-id'),
    })
  })

  it('rate limits /api/v1 requests and returns Retry-After', async () => {
    const app = createApp(
      loadEnv({ ...baseEnv, RATE_LIMIT_MAX: '2', RATE_LIMIT_WINDOW_MS: '60000' }),
    )
    const first = await app.request('/api/v1/users/me')
    const second = await app.request('/api/v1/users/me')
    const third = await app.request('/api/v1/users/me')
    expect(first.status).toBe(401)
    expect(second.status).toBe(401)
    expect(third.status).toBe(429)
    expect(Number(third.headers.get('retry-after'))).toBeGreaterThan(0)
    const body = await third.json()
    expect(body.error).toMatchObject({
      code: 'RATE_LIMITED',
      request_id: third.headers.get('x-request-id'),
    })

    const health = await app.request('/health')
    expect(health.status).toBe(200)
  })

  it('logs request metadata without tokens or payloads', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      const app = createApp(loadEnv({ ...baseEnv, NODE_ENV: 'development' }))
      const res = await app.request('/health', {
        headers: { Authorization: 'Bearer secret-token-value' },
      })
      expect(res.status).toBe(200)
      expect(spy).toHaveBeenCalledTimes(1)
      const logged = JSON.parse(String(spy.mock.calls[0][0]))
      expect(logged).toMatchObject({ method: 'GET', path: '/health', status: 200 })
      expect(typeof logged.request_id).toBe('string')
      expect(typeof logged.duration_ms).toBe('number')
      expect(JSON.stringify(logged)).not.toContain('secret-token-value')
    } finally {
      spy.mockRestore()
    }
  })
})
