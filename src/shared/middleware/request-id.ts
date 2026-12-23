import { requestId } from 'hono/request-id'

export const requestIdMiddleware = requestId({
  headerName: 'X-Request-Id',
  generator: () => `req_${crypto.randomUUID()}`,
})
