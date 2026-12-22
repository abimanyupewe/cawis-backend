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
