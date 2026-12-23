# Progres Pengerjaan Backend CAWIS

Catatan per fase. Jangan commit/merge otomatis; perubahan dibiarkan untuk direview.

## Fase 0 — Baseline (branch `feat/backend-fase-0-baseline`)

- Status: selesai
- Tanggal: 2026-12-22
- Perubahan:
  - Tambah `.env.example` di root project (env dasar, database Neon pooled `DATABASE_URL` + direct `DATABASE_URL_UNPOOLED` untuk migration, CORS, konfigurasi auth JWT, dan `TEST_DATABASE_URL` opsional).
  - Tambah `vitest.config.ts` dan `tests/smoke.test.ts` sebagai baseline test.
  - Tambah script npm `typecheck` dan `test`.
  - Tambah dependency dev `vitest`.
  - Tambah dependency runtime `@neondatabase/serverless` (1.2.2) dan `drizzle-orm` (0.45.4).
  - Perbarui `AGENTS.md` sesuai kondisi repo terbaru.
- Verifikasi:
  - `npm run typecheck` lulus.
  - `npm test` lulus.
  - Koneksi Neon dicek dengan query `select 1` via `@neondatabase/serverless` Pool:
    - `DATABASE_URL` (pooled) OK.
    - `DATABASE_URL_UNPOOLED` (direct) OK.
- Keputusan:
  - Auth self-managed (JWT access + refresh token) dengan Neon PostgreSQL.
  - Package manager npm.
  - Test memakai Vitest.
- TBD / blocker:
  - Provider auth tidak diperlukan lagi (self-managed).

## Fase 1 — Fondasi HTTP (branch `feat/backend-fase-1-http-foundation`)

- Status: selesai
- Tanggal: 2026-12-22
- Perubahan:
  - Tambah `src/config/env.ts`: validasi env pakai Zod, fail-fast tanpa membocorkan nilai, parser `CORS_ORIGINS`.
  - Pisah `src/app.ts` (`createApp(env)`) dari `src/index.ts` (entrypoint Vercel).
  - Tambah request ID middleware (`X-Request-Id`, generated `req_<uuid>`, echo incoming valid ID).
  - Tambah error envelope standar (`src/shared/errors/app-error.ts`) dan handler 404/AppError/HTTPException/500.
  - Tambah CORS middleware berbasis whitelist `CORS_ORIGINS`.
  - Tambah `GET /health` publik dengan response `{ data: { status: "ok" }, meta: { request_id } }`.
  - Tambah dependency `zod`.
  - Tambah test terkelompok `tests/app.test.ts` (env, health, request ID, error envelope, CORS, AppError).
  - Perbarui `AGENTS.md` (catatan Hono CLI tidak memuat `.env`).
- Verifikasi:
  - `npm run typecheck` lulus.
  - `npm test` lulus (7 test).
  - `hono request /health` dengan `.env` mengembalikan 200 OK.
- Keputusan:
  - `CORS_ORIGINS` dipisah koma; nilai `*` mengizinkan semua origin.
  - Detail error internal tidak dikirim ke response.
- TBD / blocker:
  - Database (Drizzle schema + migration) masuk Fase 2.
## Fase 2 — Database (branch `feat/backend-fase-2-database`)

- Status: selesai
- Tanggal: 2026-12-22
- Catatan branch: branch ini dibuat dari `development` lokal yang belum memuat Fase 1; file Fase 2 dibuat terpisah agar tetap kompatibel saat digabung dengan Fase 1.
- Perubahan:
  - Tambah schema Drizzle di `src/infrastructure/database/schema/`:
    - `auth.ts`: `users`, `refresh_tokens`.
    - `domain.ts`: `accounts`, `categories`, `transfer_groups`, `transactions`, `pockets`, `pocket_transactions`, `budgets`, `financial_goals`, `goal_contributions`.
    - `sync.ts`: `sync_changes`, `idempotency_records`.
  - Tambah koneksi Drizzle + Neon WebSocket pool di `src/infrastructure/database/client.ts` (`createDatabase(connectionString)`).
  - Tambah `drizzle.config.ts` (memakai `DATABASE_URL_UNPOOLED` untuk migration, fallback `DATABASE_URL`).
  - Tambah migration `drizzle/0000_loose_pet_avengers.sql` dan meta journal/snapshot.
  - Tambah script npm `db:generate` dan `db:migrate`.
  - Tambah dependency `drizzle-kit`, `dotenv`, `ws`, `@types/ws`.
- Verifikasi:
  - `npm run typecheck` lulus.
  - `npm test` lulus (1 smoke test).
  - `npm run db:generate` menghasilkan 13 tabel.
  - `npm run db:migrate` berhasil diterapkan ke Neon.
  - Query `information_schema.tables` mengonfirmasi 13 tabel ada.
- Keputusan:
  - Nominal dan revision memakai `BIGINT` mode `number`.
  - Tipe domain/enum disimpan sebagai `TEXT` karena kontrak domain final masih TBD.
  - Runtime memakai `DATABASE_URL` (pooled) + `drizzle-orm/neon-serverless`; migration memakai `DATABASE_URL_UNPOOLED` (direct).
- TBD / blocker:
  - Composite FK ownership `(user_id, parent_id)` belum diterapkan (menunggu keputusan desain).
  - Wiring DB ke app/auth/sync masuk fase berikutnya.

## Fase 3 — Auth & User (branch `feat/backend-fase-3-auth-user`)

- Status: selesai
- Tanggal: 2026-12-22
- Perubahan:
  - Tambah kolom `users.password_hash` (NOT NULL) + migration `drizzle/0001_glossy_molten_man.sql`.
  - Wiring database ke app lewat `createApp(env, { db })` (default `createDatabase(env.DATABASE_URL).db`).
  - Tambah modul auth:
    - `src/modules/auth/password.ts`: hash/verify Argon2id memakai `@noble/hashes` (pure JS, format hash menyimpan salt + parameter).
    - `src/modules/auth/tokens.ts`: JWT access token (`jose`, HS256) + refresh token opaque random, hash SHA-256 disimpan di DB.
    - `src/modules/auth/routes.ts`: `POST /api/v1/auth/register`, `/login`, `/refresh` (rotasi + deteksi reuse), `/logout`.
    - `src/modules/users/routes.ts`: `GET /api/v1/users/me` (privat).
    - `src/shared/middleware/auth.ts`: bearer auth middleware.
    - `src/shared/http/validate.ts`: validasi JSON body dengan Zod + error `VALIDATION_ERROR`.
  - Tambah dependency `jose` dan `@noble/hashes`.
  - Tambah test terkelompok `tests/auth.test.ts`: validasi payload, register/duplikat, login, proteksi `/users/me`, rotasi/reuse refresh token, logout, parsing durasi token.
- Verifikasi:
  - `npm run typecheck` lulus.
  - `npm test` lulus (13 test, termasuk integration flow ke Neon).
  - `hono routes` menampilkan 6 route terdaftar.
- Keputusan:
  - Self-managed auth: `auth_subject` = email lowercase, password Argon2id, access token JWT 15m, refresh token opaque 30d dengan rotasi dan revoke.
  - Tidak memakai native addon Argon2 (`@node-rs/argon2`) karena bundler Hono CLI gagal memuat file `.node`; pakai `@noble/hashes` argon2id.
  - Logout bersifat idempoten dan tidak membocorkan apakah token ada.
- TBD / blocker:
  - Belum ada rate limit pada endpoint auth.
  - Sync push/pull masuk Fase 4/5.

## Fase 4 — Sync Push (branch `feat/backend-fase-4-sync-push`)

- Status: selesai
- Tanggal: 2026-12-23
- Perubahan:
  - Tambah `src/modules/sync/entities.ts`: schema Zod payload untuk 9 entity (`account`, `category`, `transfer_group`, `transaction`, `pocket`, `pocket_transaction`, `budget`, `financial_goal`, `goal_contribution`) + mapping payload snake_case ke kolom Drizzle.
  - Tambah `src/modules/sync/routes.ts`: `POST /api/v1/sync/push` privat.
    - Wajib header `Idempotency-Key` (maks 255).
    - Hash request SHA-256 disimpan di `idempotency_records`; replay payload sama mengembalikan response cached, payload beda → 409 `IDEMPOTENCY_KEY_REUSED`.
    - Validasi envelope (`schema_version: 1`, 1–100 operasi).
    - Per operasi: cek ownership, revision/base_revision conflict, create/update/upsert, delete tombstone (`deleted_at`), revision increment, catat `sync_changes`.
    - Batch diproses dalam transaksi; hasil per operasi `applied` / `conflict` / `rejected`.
    - Payload invalid per operasi → `rejected` `VALIDATION_ERROR`; entity milik user lain → `rejected` `FORBIDDEN`; entity tidak ada → `rejected` `RESOURCE_NOT_FOUND`.
  - Mount route `/api/v1/sync` di `src/app.ts`.
  - Tambah test `tests/sync-push.test.ts`: auth, header idempotency, validasi batch, upsert + replay + key reuse, conflict revision, update, tombstone, payload invalid, cross-user isolation, entity missing.
- Verifikasi:
  - `npm run typecheck` lulus.
  - `npm test` lulus (17 test).
  - `hono routes` akan mencantumkan `/api/v1/sync/push`.
- Keputusan:
  - Idempotency per-request lewat header `Idempotency-Key`; `operation_id` hanya untuk korelasi response (belum ada tabel dedupe per operasi).
  - Batch bersifat partial-success per operasi namun atomik untuk error tak terduga (semua rollback).
  - Payload entity divalidasi berbasis skema DB karena kontrak final tiap entity masih TBD; field asing diabaikan.
  - Field `user_id` dari client tidak pernah dipakai untuk ownership.
- TBD / blocker:
  - Kontrak payload final tiap entity perlu diselaraskan dengan mobile.
  - Sync pull (cursor + tombstone) masuk Fase 5.
  - Rate limit dan batas ukuran body belum diterapkan.

## Fase 5 — Sync Pull (branch `feat/backend-fase-5-sync-pull`)

- Status: selesai
- Tanggal: 2026-12-23
- Perubahan:
  - Tambah `src/modules/sync/cursor.ts`: cursor opaque terikat `userId` + sequence, ditandatangani HMAC-SHA256 memakai `AUTH_JWT_SECRET`, validasi timing-safe.
  - Tambah `GET /api/v1/sync/changes?cursor=<opaque>&limit=100` privat di `src/modules/sync/routes.ts`.
    - `limit` default 100, min 1, max 500.
    - Query `sync_changes` milik user dengan `sequence > cursor`, urut `sequence ASC`, ambil `limit + 1` untuk `has_more`.
    - Payload upsert diambil dari state entity saat ini (konversi camelCase DB → snake_case); delete/tombstone mengembalikan `payload: null`.
    - `next_cursor` = cursor sequence terakhir halaman; cursor dari user lain atau dimodifikasi ditolak 400.
  - Tambah helper `rowToPayload` di `src/modules/sync/entities.ts`.
  - Tambah test `tests/sync-pull.test.ts`: auth, validasi cursor/limit, urutan perubahan + payload + tombstone, pagination, cursor user binding/tamper, isolasi antar user.
- Verifikasi:
  - `npm run typecheck` lulus.
  - `npm test` lulus (21 test).
  - `hono routes` mencantumkan `GET /api/v1/sync/changes`.
- Keputusan:
  - Cursor ditandatangani HMAC agar tidak bisa dipalsukan; bukan sekadar base64.
  - `sync_changes` tidak menyimpan snapshot payload (sesuai open decision desain DB), jadi pull mengembalikan state entity terkini untuk upsert.
- TBD / blocker:
  - Retensi tombstone belum ditentukan.
  - Rate limit dan batas ukuran body belum diterapkan (masuk Fase 6 hardening).

## Fase 6 — Hardening (branch `feat/backend-fase-6-hardening`)

- Status: selesai
- Tanggal: 2026-12-23
- Perubahan:
  - Tambah env `BODY_LIMIT_BYTES` (default 1 MiB), `RATE_LIMIT_MAX` (default 100), `RATE_LIMIT_WINDOW_MS` (default 60 detik) di `src/config/env.ts` dan `.env.example`.
  - Tambah security headers via `secureHeaders()` Hono.
  - Tambah body limit middleware (`413` + error envelope standar) untuk semua request.
  - Tambah rate limit in-memory per IP untuk `/api/v1/*` (`429 RATE_LIMITED` + `Retry-After`); OPTIONS tidak dihitung.
  - Tambah structured request logger (JSON: request_id, method, path, status, duration_ms) yang tidak mencatat body/token/payload; nonaktif saat `NODE_ENV=test`.
  - Tambah test `tests/hardening.test.ts`: security headers, body limit 413, rate limit 429 + Retry-After, log aman tanpa token.
  - Perbarui `README.md` dengan cara run lokal, perintah database, daftar endpoint, dan catatan hardening.
  - Perbarui `AGENTS.md`.
- Verifikasi:
  - `npm run typecheck` lulus.
  - `npm test` lulus (25 test).
  - `hono request /health` mengembalikan 200 OK dengan header keamanan.
- Keputusan:
  - Rate limit in-memory per instance (cukup untuk MVP/single instance Vercel); ada komentar `shortcut:` untuk diganti shared store saat multi-instance.
  - Body limit global memakai envelope error yang sama (`VALIDATION_ERROR`, status 413).
  - Logger hanya metadata request; query string tidak dicatat.
- TBD / blocker:
  - Rate limit terdistribusi (Redis/Upstash) untuk produksi multi-instance.
  - Retensi tombstone & kebijakan penghapusan akun masih belum ditetapkan.
  - Monitoring/alerting dan OpenAPI belum dibuat.

## Deployment Vercel

- Status: siap deploy (belum di-deploy dari sesi ini)
- Tanggal: 2026-12-23
- Perubahan:
  - Tambah `engines.node >=22.12.0` di `package.json` (syarat Hono v5).
  - Tambah `.vercelignore` untuk mengecualikan `.env*`, `dev/`, `tests/`, config dev, dan markdown dari upload deploy.
  - Tambah runbook `dev/DEPLOYMENT.md`: link project, checklist env Production/Preview, migration dengan `DATABASE_URL_UNPOOLED`, deploy preview/prod, dan verifikasi `/health` + flow auth/sync.
  - Perbarui `README.md` dan `AGENTS.md`.
- Verifikasi:
  - `npm run typecheck` lulus.
  - `npm test` lulus (25 test).
  - Belum ada deploy/build Vercel dari sesi ini karena project Vercel lokal belum ter-link/terautentikasi.
- Keputusan:
  - Tetap zero-config Hono Vercel; tidak menambah `vercel.json`.
  - Migration dijalankan terkontrol sebelum deploy, bukan otomatis di function.
- TBD / blocker:
  - User perlu `npx vercel link`, mengisi env Production/Preview, lalu deploy manual (`npx vercel deploy --prod`).
