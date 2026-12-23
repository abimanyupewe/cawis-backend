# Deployment Runbook — Vercel

Backend adalah Hono app zero-config di Vercel: entrypoint `src/index.ts` (default export), Node.js `>=22.12.0` (lihat `engines` di `package.json`). Tidak perlu `vercel.json` atau build command khusus.

## 1. Link project

```bash
npx vercel link
```

Pilih/ buat project `cawis-backend`, root directory `./`. Folder `.vercel/` tidak di-commit.

## 2. Environment variables (Production & Preview)

Set di Vercel Project Settings → Environment Variables (jangan commit nilai asli):

| Variable | Production | Catatan |
|---|---|---|
| `DATABASE_URL` | pooled Neon (`-pooler`) | runtime |
| `DATABASE_URL_UNPOOLED` | direct Neon | untuk migration (bisa hanya lokal/CI) |
| `CORS_ORIGINS` | origin web yang diizinkan, pisah koma | mobile native tidak butuh CORS; isi `*` hanya bila memang perlu |
| `AUTH_JWT_SECRET` | random ≥32 karakter | generate `openssl rand -base64 48` |
| `AUTH_JWT_ISSUER` | `cawis-backend` | |
| `AUTH_JWT_AUDIENCE` | `cawis-mobile` | |
| `AUTH_ACCESS_TOKEN_TTL` | `15m` | |
| `AUTH_REFRESH_TOKEN_TTL` | `30d` | |
| `BODY_LIMIT_BYTES` | opsional (default 1048576) | |
| `RATE_LIMIT_MAX` | opsional (default 100) | in-memory per instance |
| `RATE_LIMIT_WINDOW_MS` | opsional (default 60000) | |

`NODE_ENV=production` di-set otomatis oleh Vercel. `PORT` tidak perlu diisi.

## 3. Jalankan migration database

Jalankan sebelum deploy pertama / setiap ada migration baru, memakai direct connection:

```bash
DATABASE_URL_UNPOOLED="postgresql://..." npm run db:migrate
```

Jangan menjalankan `db:migrate` otomatis di setiap request function.

## 4. Deploy

```bash
npx vercel deploy          # preview
npx vercel deploy --prod   # production
```

## 5. Verifikasi

```bash
curl https://<domain-vercel>/health
```

Pastikan response `200` dengan `{ "data": { "status": "ok" }, "meta": { "request_id": "..." } }`, lalu uji `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, dan `POST /api/v1/sync/push` dengan header `Idempotency-Key`.

## Catatan

- `dev/`, `tests/`, `.env*` dikecualikan dari upload deploy lewat `.vercelignore`.
- Vercel Hono preset memilih entrypoint `src/app.ts`/`src/server.ts` lebih dulu dari `src/index.ts`; factory app sengaja diberi nama `src/create-app.ts`, dan `src/index.ts` mengimpor tipe dari `hono` agar terdeteksi sebagai entrypoint.
- Rate limit saat ini in-memory per instance; trafik multi-instance butuh shared store.
- jika CLI melaporkan project tidak ter-link, jalankan ulang `npx vercel link`.
