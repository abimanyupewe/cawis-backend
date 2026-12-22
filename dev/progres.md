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
