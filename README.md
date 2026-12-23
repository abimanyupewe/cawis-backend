<div align="center">

# CAWIS Backend

**Auth dan Cloud Sync API untuk aplikasi personal finance local-first.**

Backend API untuk CAWIS, aplikasi Android personal finance tracker yang tetap berjalan penuh secara offline dengan SQLite lokal. Repository ini menyediakan autentikasi pengguna, sinkronisasi opsional antar perangkat, dan penyimpanan cloud di Neon PostgreSQL.

[![Hono](https://img.shields.io/badge/Hono-5-black?style=for-the-badge&logo=hono&logoColor=white)](https://hono.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.12-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-0.45-C5F74F?style=for-the-badge&logo=drizzle&logoColor=black)](https://orm.drizzle.team)
[![Neon PostgreSQL](https://img.shields.io/badge/Neon-PostgreSQL-00E599?style=for-the-badge&logo=postgresql&logoColor=black)](https://neon.com)
[![Vercel](https://img.shields.io/badge/Vercel-Deploy-black?style=for-the-badge&logo=vercel&logoColor=white)](https://vercel.com)
[![Vitest](https://img.shields.io/badge/Vitest-5-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)](https://vitest.dev)

[Quickstart](#quickstart) · [Arsitektur](#arsitektur) · [API](#api) · [Environment](#environment-variables) · [Deployment](#deploy-ke-vercel) · [Batasan](#status-dan-batasan)

</div>

## Daftar Isi

- [Ringkasan](#ringkasan)
- [Quickstart](#quickstart)
- [Arsitektur](#arsitektur)
- [Stack](#stack)
- [Fitur](#fitur)
- [API](#api)
- [Model Sync](#model-sync)
- [Environment Variables](#environment-variables)
- [Database dan Migration](#database-dan-migration)
- [Keamanan dan Hardening](#keamanan-dan-hardening)
- [Testing](#testing)
- [Deploy ke Vercel](#deploy-ke-vercel)
- [Status dan Batasan](#status-dan-batasan)
- [Dokumentasi Lain](#dokumentasi-lain)

## Ringkasan

CAWIS adalah aplikasi personal finance tracker local-first. Aplikasi mobile tetap dapat dipakai saat offline; backend ini menangani autentikasi dan sinkronisasi cloud secara opsional.

Backend ini mencakup:

- Registrasi, login, refresh token rotation, dan logout dengan auth self-managed.
- Profil pengguna terautentikasi.
- Sync push dan pull berbasis revision, idempotency, cursor opaque, dan tombstone.
- Isolasi data per pengguna pada setiap query dan operasi tulis.
- Response envelope dan error format yang konsisten.
- Migration database yang ter-commit di repository.

Semua endpoint menggunakan base path `/api/v1` kecuali health check.

## Quickstart

Prasyarat: Node.js `>=22.12.0`, npm, Vercel CLI (`npm i -g vercel`), dan database Neon PostgreSQL.

```bash
npm install
cp .env.example .env
# Isi DATABASE_URL, DATABASE_URL_UNPOOLED, AUTH_JWT_SECRET, dan variabel lain di .env

npm run db:migrate
vercel dev
```

Verifikasi tanpa menyalakan dev server:

```bash
npm run typecheck
npm test
node --env-file=.env ./node_modules/@hono/cli/dist/cli.js request /health
```

Contoh request:

```bash
curl http://localhost:3000/health
```

```json
{
  "data": { "status": "ok" },
  "meta": { "request_id": "req_..." }
}
```

Catatan: `src/index.ts` hanya default-export Hono app untuk Vercel, sehingga `tsx src/index.ts` tidak membuka port HTTP.

## Arsitektur

```mermaid
flowchart LR
  Mobile[Flutter Mobile App] -->|HTTPS JSON| API[Hono API on Vercel]
  API --> Auth[Auth Module]
  API --> Sync[Sync Module]
  Auth --> DB[(Neon PostgreSQL)]
  Sync --> DB
```

Backend memakai modular monolith dengan pemisahan konfigurasi, middleware/error bersama, modul domain, dan infrastruktur database.

```text
.
├── src/
│   ├── index.ts                         # Entrypoint Vercel: load env + default export app
│   ├── create-app.ts                    # Rakit middleware, route, error handler
│   ├── config/
│   │   └── env.ts                       # Validasi env Zod, parsing CORS origins
│   ├── docs/
│   │   └── openapi.ts                   # OpenAPI 3.0 spec untuk Scalar
│   ├── infrastructure/
│   │   └── database/
│   │       ├── client.ts                # createDatabase(): Drizzle + Neon Pool
│   │       └── schema/
│   │           ├── auth.ts              # users, refresh_tokens
│   │           ├── domain.ts            # accounts, categories, transfers, transactions, pockets, budgets, goals
│   │           ├── sync.ts              # sync_changes, idempotency_records
│   │           └── index.ts
│   ├── modules/
│   │   ├── auth/
│   │   │   ├── password.ts              # Argon2id hash/verify
│   │   │   ├── tokens.ts                # JWT access token, refresh token, duration parser
│   │   │   └── routes.ts                # /api/v1/auth/*
│   │   ├── users/
│   │   │   └── routes.ts                # /api/v1/users/me
│   │   └── sync/
│   │       ├── entities.ts              # Schema payload entity + mapping kolom DB
│   │       ├── cursor.ts                # Encode/decode cursor HMAC
│   │       └── routes.ts                # /api/v1/sync/push dan /changes
│   └── shared/
│       ├── errors/app-error.ts          # AppError, errorBody, kode error
│       ├── http/validate.ts             # Validasi body/query dengan Zod
│       ├── middleware/
│       │   ├── auth.ts                  # Bearer auth middleware
│       │   ├── body-limit.ts            # Body limit 413
│       │   ├── cors.ts                  # CORS whitelist
│       │   ├── logger.ts                # Structured request log
│       │   ├── rate-limit.ts            # Rate limit in-memory per IP
│       │   └── request-id.ts            # Request ID middleware
│       └── types.ts                     # Tipe Hono context variables
├── drizzle/                             # Migration SQL + snapshot/journal Drizzle Kit
├── tests/                               # Test Vitest per area
├── dev/                                 # Dokumen PRD/SRS/SDD/API/DB, progres, deployment runbook
├── drizzle.config.ts
├── vitest.config.ts
├── tsconfig.json
├── package.json
└── .env.example
```

## Stack

| Komponen | Teknologi | Kegunaan |
|---|---|---|
| Runtime | Node.js >= 22.12.0 | Runtime serverless Vercel dan local development |
| Bahasa | TypeScript 7 (strict, ESM, NodeNext) | Type safety dan modul ESM |
| Framework | Hono 5 | HTTP routing, middleware, adapter serverless |
| Database | Neon PostgreSQL | Penyimpanan cloud, pooled connection untuk runtime, direct untuk migration |
| ORM | Drizzle ORM + Drizzle Kit | Schema, query, dan migration SQL |
| Driver database | `@neondatabase/serverless` + `ws` | Query PostgreSQL via Neon WebSocket untuk interactive transaction |
| Validasi | Zod 4 | Validasi environment, payload request, dan payload entity sync |
| Auth | `jose` + `@noble/hashes` | JWT access token HS256 dan hash password Argon2id |
| Deployment | Vercel | Hosting fungsi serverless (zero-config Hono) |
| Testing | Vitest 5 | Unit test dan integration test |
| Logging | JSON terstruktur via `console` | Metadata request tanpa token/payload sensitif |

Alasan memakai `@noble/hashes` untuk Argon2id: implementation pure JavaScript sehingga dapat dibundel oleh Hono CLI/Vercel, sedangkan addon native (`.node`) gagal dibundel oleh esbuild pada Hono CLI.

## Fitur

### Autentikasi dan Pengguna

- Registrasi dengan email dan password (Argon2id, format hash menyimpan salt dan parameter).
- Login dengan email case-insensitive dan password verification.
- Access token JWT HS256 dengan issuer, audience, subject, dan expiration.
- Refresh token opaque acak 32 byte; hanya hash SHA-256 yang disimpan di database.
- Rotasi refresh token: token lama di-revoke dan token baru dibuat dalam transaksi; reuse token lama ditolak.
- Logout bersifat idempoten dengan me-revoke refresh token.
- Endpoint profil pengguna yang wajib bearer access token.

### Cloud Sync

- Push batch operasi perubahan (`upsert`, `create`, `update`, `delete`) dalam satu transaksi.
- Dukungan 9 entity domain: `account`, `category`, `transfer_group`, `transaction`, `pocket`, `pocket_transaction`, `budget`, `financial_goal`, `goal_contribution`.
- Idempotency per request melalui header `Idempotency-Key`; replay payload sama mengembalikan response cached, payload berbeda ditolak `IDEMPOTENCY_KEY_REUSED`.
- Deteksi konflik berbasis `base_revision`; operasi konflik mengembalikan `current_revision` tanpa overwrite diam-diam.
- Delete dipropagasikan sebagai tombstone (`deleted_at`) dan dicatat di `sync_changes`.
- Pull perubahan incremental berbasis cursor opaque terikat user, ditandatangani HMAC-SHA256.
- Pagination dengan `limit` dan `has_more`.
- Isolasi data antar pengguna pada push dan pull.

### Hardening

- Security headers via `secureHeaders()` Hono.
- Pembatasan ukuran body request global.
- Rate limit per IP untuk `/api/v1/*` dengan response `429 RATE_LIMITED` dan header `Retry-After`.
- Request ID untuk setiap request (`X-Request-Id`, format `req_<uuid>`).
- Error envelope standar tanpa stack trace dan tanpa detail internal.
- Logging metadata request saja (tanpa body, token, atau payload finansial).

## API

Semua response sukses menggunakan envelope:

```json
{
  "data": {},
  "meta": { "request_id": "req_<uuid>" }
}
```

Semua response error menggunakan envelope:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request payload is invalid.",
    "request_id": "req_<uuid>",
    "details": []
  }
}
```

Kode error: `UNAUTHENTICATED`, `FORBIDDEN`, `VALIDATION_ERROR`, `RESOURCE_NOT_FOUND`, `CONFLICT`, `IDEMPOTENCY_KEY_REUSED`, `RATE_LIMITED`, `INTERNAL_ERROR`.

### Ringkasan Endpoint

| Method | Path | Auth | Deskripsi |
|---|---|---|---|
| GET | `/health` | Publik | Health check |
| POST | `/api/v1/auth/register` | Publik | Registrasi pengguna |
| POST | `/api/v1/auth/login` | Publik | Login |
| POST | `/api/v1/auth/refresh` | Publik | Rotasi refresh token |
| POST | `/api/v1/auth/logout` | Publik | Revoke refresh token |
| GET | `/api/v1/users/me` | Bearer | Profil pengguna saat ini |
| POST | `/api/v1/sync/push` | Bearer + `Idempotency-Key` | Push batch perubahan |
| GET | `/api/v1/sync/changes` | Bearer | Pull perubahan incremental |
| GET | `/docs` | Publik | Dokumentasi API interaktif (Scalar) |
| GET | `/openapi.json` | Publik | OpenAPI specification |

### Health

`GET /health` — publik, tidak membocorkan detail infrastruktur atau secret.

```json
{
  "data": { "status": "ok" },
  "meta": { "request_id": "req_..." }
}
```

### Authentication

#### `POST /api/v1/auth/register`

```json
{
  "email": "user@example.com",
  "password": "minimal8karakter"
}
```

Response `201`:

```json
{
  "data": {
    "user": { "id": "uuid", "email": "user@example.com" },
    "access_token": "jwt",
    "refresh_token": "opaque-token",
    "token_type": "Bearer",
    "expires_in": 900
  },
  "meta": { "request_id": "req_..." }
}
```

Email duplikat menghasilkan `409 CONFLICT`.

#### `POST /api/v1/auth/login`

Body sama dengan register. Response `200` sama dengan register. Kredensial salah menghasilkan `401 UNAUTHENTICATED`.

#### `POST /api/v1/auth/refresh`

```json
{ "refresh_token": "opaque-token" }
```

Response `200` berisi user, access token baru, dan refresh token baru (rotasi). Refresh token lama langsung tidak berlaku; reuse menghasilkan `401 UNAUTHENTICATED`.

#### `POST /api/v1/auth/logout`

```json
{ "refresh_token": "opaque-token" }
```

Response `200`:

```json
{ "data": { "success": true }, "meta": { "request_id": "req_..." } }
```

Logout idempoten; token yang sudah tidak ada tetap menghasilkan sukses.

### User

#### `GET /api/v1/users/me`

```text
Authorization: Bearer <access-token>
```

Response `200`:

```json
{
  "data": { "id": "uuid", "email": "user@example.com" },
  "meta": { "request_id": "req_..." }
}
```

Tanpa token atau token invalid/expired menghasilkan `401 UNAUTHENTICATED`.

### Sync Push

#### `POST /api/v1/sync/push`

```text
Authorization: Bearer <access-token>
Idempotency-Key: <unique-key>
Content-Type: application/json
```

```json
{
  "schema_version": 1,
  "operations": [
    {
      "operation_id": "uuid",
      "entity_type": "transaction",
      "entity_id": "uuid",
      "operation": "upsert",
      "base_revision": 0,
      "payload": {
        "account_id": "uuid",
        "type": "EXPENSE",
        "amount": 25000,
        "transaction_date": "2026-12-22T10:00:00Z"
      }
    }
  ]
}
```

Aturan:

- `schema_version` wajib `1`.
- `operations` berisi 1 sampai 100 operasi.
- `operation`: `upsert`, `create`, `update`, atau `delete`.
- `base_revision` minimal `0`; create/upsert entity baru memakai `0`.
- `payload` wajib untuk create/update/upsert dan boleh `null` untuk delete.
- `Idempotency-Key` wajib, maksimal 255 karakter.
- `user_id` tidak pernah dibaca dari payload; ownership diambil dari token.

Response `200`:

```json
{
  "data": {
    "results": [
      { "operation_id": "uuid", "status": "applied", "revision": 1 }
    ]
  },
  "meta": { "request_id": "req_..." }
}
```

Status per operasi:

- `applied` — perubahan diterapkan dan `sync_changes` tercatat.
- `conflict` — `base_revision` tidak sesuai; berisi `current_revision`, tidak ada overwrite.
- `rejected` — berisi `error.code`: `VALIDATION_ERROR`, `FORBIDDEN`, atau `RESOURCE_NOT_FOUND`.

Batch diproses dalam satu transaksi database; error tak terduga me-rollback seluruh batch. Konflik/rejected per operasi dikembalikan sebagai hasil partial-success.

Jika `Idempotency-Key` dikirim ulang dengan payload sama, response cached dikembalikan tanpa menerapkan perubahan dua kali. Payload berbeda dengan key yang sama menghasilkan `409 IDEMPOTENCY_KEY_REUSED`.

Entity type yang didukung: `account`, `category`, `transfer_group`, `transaction`, `pocket`, `pocket_transaction`, `budget`, `financial_goal`, `goal_contribution`.

### Sync Pull

#### `GET /api/v1/sync/changes?cursor=<opaque>&limit=100`

```text
Authorization: Bearer <access-token>
```

Query:

- `cursor` opsional; jika kosong mulai dari awal.
- `limit` default `100`, minimal `1`, maksimal `500`.

Response `200`:

```json
{
  "data": {
    "changes": [
      {
        "sequence": 120,
        "entity_type": "transaction",
        "entity_id": "uuid",
        "operation": "upsert",
        "revision": 3,
        "payload": { "account_id": "uuid", "type": "EXPENSE", "amount": 25000 },
        "changed_at": "2026-12-22T10:05:00Z"
      },
      {
        "sequence": 121,
        "entity_type": "pocket",
        "entity_id": "uuid",
        "operation": "delete",
        "revision": 4,
        "payload": null,
        "changed_at": "2026-12-22T10:06:00Z"
      }
    ],
    "next_cursor": "opaque-cursor",
    "has_more": false
  },
  "meta": { "request_id": "req_..." }
}
```

Cursor bersifat opaque, terikat user, dan ditandatangani HMAC; cursor dari user lain atau yang dimodifikasi ditolak `400 VALIDATION_ERROR`.

## Model Sync

```mermaid
sequenceDiagram
  participant M as Mobile App
  participant A as Hono API
  participant D as Neon PostgreSQL

  M->>A: POST /api/v1/sync/push (batch + Idempotency-Key)
  A->>D: Validasi ownership, revision, idempotency
  D-->>A: results
  A-->>M: applied / conflict / rejected

  M->>A: GET /api/v1/sync/changes?cursor=...
  A->>D: Ambil sync_changes setelah sequence cursor
  D-->>A: changes + next sequence
  A-->>M: changes + next_cursor + has_more
```

1. Mobile menyimpan data utama di SQLite lokal dan mencatat perubahan lokal.
2. Mobile memanggil `POST /api/v1/sync/push` dengan batch operasi dan `Idempotency-Key`.
3. Server memverifikasi bearer token, memvalidasi envelope, lalu memproses setiap operasi dalam transaksi:
   - memastikan entity milik user;
   - membandingkan `base_revision` untuk deteksi konflik;
   - menerapkan create/update/delete (tombstone) dan menaikkan `revision`;
   - mencatat perubahan di `sync_changes` dengan sequence berurutan.
4. Mobile memanggil `GET /api/v1/sync/changes` dengan cursor terakhir untuk mengambil perubahan incremental, termasuk tombstone.
5. Client menerapkan perubahan secara idempoten dan menyimpan `next_cursor`.

Catatan: `sync_changes` tidak menyimpan snapshot payload per perubahan. Pull mengembalikan state entity terkini untuk operasi upsert dan `payload: null` untuk delete. Jika ada beberapa perubahan untuk entity yang sama dalam satu halaman pull, client harus memprosesnya berurutan atau melakukan upsert idempoten.

## Environment Variables

Lihat `.env.example`. Variabel wajib dan opsional:

| Variable | Wajib | Default | Keterangan |
|---|---|---|---|
| `NODE_ENV` | tidak | `development` | `development`, `test`, atau `production` |
| `PORT` | tidak | `3000` | Hanya untuk environment lokal/Vercel dev |
| `DATABASE_URL` | ya | - | Connection string Neon **pooled** (`-pooler`) untuk runtime |
| `DATABASE_URL_UNPOOLED` | tidak* | fallback `DATABASE_URL` | Connection string Neon **direct** untuk migration |
| `CORS_ORIGINS` | tidak | kosong | Daftar origin dipisah koma; `*` mengizinkan semua origin |
| `AUTH_JWT_SECRET` | ya | - | Secret JWT minimal 32 karakter; generate acak di production |
| `AUTH_JWT_ISSUER` | ya | - | Klaim `iss` JWT, contoh `cawis-backend` |
| `AUTH_JWT_AUDIENCE` | ya | - | Klaim `aud` JWT, contoh `cawis-mobile` |
| `AUTH_ACCESS_TOKEN_TTL` | tidak | `15m` | Durasi access token, format `s`/`m`/`h`/`d` |
| `AUTH_REFRESH_TOKEN_TTL` | tidak | `30d` | Durasi refresh token, format `s`/`m`/`h`/`d` |
| `TEST_DATABASE_URL` | tidak | - | Database terpisah opsional untuk integration test |
| `BODY_LIMIT_BYTES` | tidak | `1048576` | Batas ukuran body request dalam byte |
| `RATE_LIMIT_MAX` | tidak | `100` | Jumlah request maksimal per IP per window untuk `/api/v1/*` |
| `RATE_LIMIT_WINDOW_MS` | tidak | `60000` | Window rate limit dalam milidetik |

\* Wajib diisi untuk menjalankan `db:migrate`/`db:generate`; runtime hanya membutuhkan `DATABASE_URL`. Jangan commit file `.env`.

## Database dan Migration

Schema Drizzle berada di `src/infrastructure/database/schema/` dan migration SQL berada di `drizzle/`.

Tabel utama:

- Auth: `users`, `refresh_tokens`
- Domain: `accounts`, `categories`, `transfer_groups`, `transactions`, `pockets`, `pocket_transactions`, `budgets`, `financial_goals`, `goal_contributions`
- Sync: `sync_changes`, `idempotency_records`

Membuat migration baru:

```bash
npm run db:generate
```

Menerapkan migration ke database:

```bash
npm run db:migrate
```

`drizzle.config.ts` memakai `DATABASE_URL_UNPOOLED` (direct) bila tersedia, fallback ke `DATABASE_URL`. Runtime aplikasi memakai `DATABASE_URL` pooled dengan driver Neon WebSocket karena sync push membutuhkan interactive transaction.

## Keamanan dan Hardening

- Password tidak pernah disimpan mentah; Argon2id dengan salt acak per password.
- Refresh token hanya disimpan sebagai hash SHA-256; token asli hanya dikirim ke client.
- Access token JWT diverifikasi issuer, audience, algorithm HS256, dan expiration.
- `AUTH_JWT_SECRET` minimal 32 karakter; di production gunakan secret acak yang kuat.
- Semua endpoint privat mengambil `userId` dari token terverifikasi.
- Query data selalu dibatasi `user_id`; entity milik user lain ditolak.
- CORS dibatasi whitelist `CORS_ORIGINS`.
- Body request dibatasi `BODY_LIMIT_BYTES`; response `413` memakai error envelope standar.
- Rate limit per IP pada `/api/v1/*` (`RATE_LIMIT_MAX` per `RATE_LIMIT_WINDOW_MS`), response `429 RATE_LIMITED` + `Retry-After`.
- Security headers dari Hono `secureHeaders()`.
- Logger hanya mencatat `request_id`, `method`, `path`, `status`, dan `duration_ms`; tidak mencatat token, password, atau payload finansial.
- Detail error internal tidak dikirim ke client.

## Testing

Framework test: Vitest.

```bash
npm test            # run semua test sekali
npm run typecheck   # TypeScript strict check
```

Cakupan test saat ini:

- `tests/app.test.ts` — validasi environment, health check, request ID, error envelope, CORS.
- `tests/auth.test.ts` — validasi payload, register/duplikat, login, bearer auth, refresh rotation/reuse, logout, parsing durasi token.
- `tests/sync-push.test.ts` — auth, idempotency, validasi batch, upsert/update/conflict/tombstone, isolasi user.
- `tests/sync-pull.test.ts` — validasi cursor/limit, urutan perubahan, payload tombstone, pagination, cursor binding, isolasi user.
- `tests/hardening.test.ts` — security headers, body limit, rate limit, logging aman.

Integration test database memakai `.env` via `dotenv/config` dan membersihkan user yang dibuatnya. Jika `DATABASE_URL`/variabel auth tidak tersedia, suite integration di-skip.

## Deploy ke Vercel

Project ini zero-config Hono di Vercel: entrypoint `src/index.ts` default-export app, Node.js `>=22.12.0`, tanpa `vercel.json` atau custom build command.

Ringkasan langkah (detail lengkap di [dev/DEPLOYMENT.md](dev/DEPLOYMENT.md)):

```bash
npx vercel link
# Set environment variables di Vercel Dashboard (Production & Preview)
DATABASE_URL_UNPOOLED="postgresql://..." npm run db:migrate
npx vercel deploy          # preview
npx vercel deploy --prod   # production
```

Verifikasi setelah deploy:

```bash
curl https://<domain-vercel>/health
```

Lalu uji flow register, login, push, dan pull. `.vercelignore` mengecualikan `.env*`, `dev/`, `tests/`, config dev, dan markdown dari upload deploy.

## Status dan Batasan

Status saat ini: **MVP backend selesai dan siap untuk integrasi development mobile**, belum production-ready untuk trafik publik penuh.

- Kontrak payload final tiap entity masih mengikuti skema database dan perlu diselaraskan dengan aplikasi mobile.
- Pull mengembalikan state entity terkini untuk upsert, bukan snapshot per perubahan.
- `operation_id` belum di-dedupe per operasi; idempotency saat ini per request melalui `Idempotency-Key`.
- Retensi tombstone dan kebijakan penghapusan akun belum ditetapkan.
- Rate limit masih in-memory per instance; untuk trafik multi-instance di Vercel diperlukan shared store (misalnya Redis/Upstash).
- Belum ada fitur reset password, verifikasi email, ganti password, manajemen device, atau monitoring/alerting.
- OpenAPI spec di `src/docs/openapi.ts` masih ditulis manual dan perlu disinkronkan saat route berubah; belum di-generate otomatis dari Zod/route.
- Batch sync bersifat partial-success per operasi; keputusan final atomic vs partial masih terbuka di dokumen desain.
- Repository ini belum memiliki file `LICENSE`; tentukan lisensi sebelum dipublikasikan sebagai open source.

## Dokumentasi Lain

- [`dev/BACKEND-PRD.md`](dev/BACKEND-PRD.md) — product requirements.
- [`dev/BACKEND-SRS.md`](dev/BACKEND-SRS.md) — software requirements specification.
- [`dev/BACKEND-SDD.md`](dev/BACKEND-SDD.md) — software design description.
- [`dev/API-SPECIFICATION.md`](dev/API-SPECIFICATION.md) — spesifikasi API draft.
- [`dev/ENDPOINTS.md`](dev/ENDPOINTS.md) — daftar endpoint implementasi dan contoh request/response.
- [`dev/DATABASE-DESIGN.md`](dev/DATABASE-DESIGN.md) — desain database.
- [`dev/DEPLOYMENT.md`](dev/DEPLOYMENT.md) — runbook deployment Vercel.
- [`dev/progres.md`](dev/progres.md) — catatan progres per fase.
- [`AGENTS.md`](AGENTS.md) — panduan singkat untuk agent/kontributor.
