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
  - Akan dilanjutkan ke Fase 1: fondasi HTTP (validasi env, request ID, error envelope, CORS, `/health`).
