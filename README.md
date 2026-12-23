# CAWIS Backend

Hono + TypeScript API untuk auth dan Cloud Sync CAWIS, deploy ke Vercel dengan Neon PostgreSQL.

## Menjalankan lokal

Prasyarat: Node.js 22+, npm, dan Vercel CLI (`npm i -g vercel`).

```bash
npm install
cp .env.example .env # isi DATABASE_URL, DATABASE_URL_UNPOOLED, AUTH_JWT_SECRET, dll.
vc dev
```

Cek cepat tanpa dev server:

```bash
npm run typecheck
npm test
node --env-file=.env ./node_modules/@hono/cli/dist/cli.js request /health
```

## Database

```bash
npm run db:generate
npm run db:migrate
```

Runtime memakai `DATABASE_URL` (pooled, driver Neon WebSocket); migration memakai `DATABASE_URL_UNPOOLED` (direct).

## Endpoint

- `GET /health` — publik.
- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`
- `GET /api/v1/users/me` — bearer token.
- `POST /api/v1/sync/push` — bearer token + header `Idempotency-Key`.
- `GET /api/v1/sync/changes?cursor=<opaque>&limit=100` — bearer token.

Semua endpoint `/api/v1/*` dibatasi rate limit per IP (in-memory per instance), body request dibatasi `BODY_LIMIT_BYTES`, dan response memakai envelope `{ data, meta }` / `{ error: { code, message, request_id, details } }`.
