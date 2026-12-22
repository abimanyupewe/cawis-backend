import { describe, expect, it } from 'vitest'
import app from '../src/index.js'

describe('app smoke', () => {
  it('responds to GET /', async () => {
    const res = await app.request('/')
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('Hello Hono!')
  })
})
