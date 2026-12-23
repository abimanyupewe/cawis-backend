# AGENTS.md

Hono app on Vercel. `src/index.ts` loads validated env and default-exports `createApp(env)` from `src/create-app.ts`; Vercel runs it as the function. Do not name the app factory `src/app.ts` or `src/server.ts`: Vercel's Hono preset picks those filenames before `src/index.ts` and fails on the missing default export. Auth: self-managed Argon2id passwords + JWT access tokens + opaque rotating refresh tokens (hashed in DB) on Neon PostgreSQL. Drizzle schema/client live in `src/infrastructure/database/`; routes are under `/api/v1/auth`, `/api/v1/users`, and `/api/v1/sync` (push + cursor-based pull implemented). Sync pull resolves upsert payload from the current entity row (no per-change snapshot); delete payload is `null`.

## Repo state

- Package manager: npm (`package-lock.json`). Ignore `pnpm-workspace.yaml`; there is no pnpm lockfile.
- Scripts: `npm run typecheck` (`tsc --noEmit`), `npm test` (Vitest), `npm run db:generate`, `npm run db:migrate`. No lint or formatter configured.
- `tests/`, `vitest.config.ts`, and `drizzle.config.ts` are included in `tsconfig.json`, so `rootDir` is `.`.
- API docs: Scalar UI at `GET /docs`, OpenAPI JSON at `GET /openapi.json`, spec lives in `src/docs/openapi.ts`; endpoint reference is in `dev/ENDPOINTS.md`.
- Migrations live in `drizzle/` and are committed. `drizzle.config.ts` uses `DATABASE_URL_UNPOOLED` (direct) or falls back to `DATABASE_URL`; runtime uses pooled `DATABASE_URL` via `createDatabase()` with Neon WebSocket (`ws`) driver for interactive transactions.
- `.env.example` documents required env vars; real `.env` is gitignored. Auth tests load `.env` via `dotenv/config` and clean up their own user.
- Hardening: global body limit (`BODY_LIMIT_BYTES`), in-memory per-IP rate limit on `/api/v1/*` (`RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS`), Hono `secureHeaders`, and structured metadata-only request logs (disabled in `NODE_ENV=test`). Rate limit is per instance, not shared across Vercel instances.
- Auth crypto: `jose` for JWT and `@noble/hashes` for Argon2id. Do not switch to native Argon2 addons (`@node-rs/argon2` / `argon2`): Hono CLI's esbuild fails on `.node` files.
- Parent Flutter app lives at `../cawis`; this backend is a separate project.
- Never auto-commit or auto-merge; work stays in the working tree for the user to commit. Merge target is `dev`.

## Commands

- `npm install`
- `npm run typecheck`, `npm test`
- `npx hono --help`; use the Hono CLI (`hono request <path>`, `hono routes`, `hono batch -`) to check changes instead of starting a dev server. It prints JSON to stdout. It does not load `.env` itself, so run it as `node --env-file=.env ./node_modules/@hono/cli/dist/cli.js request /health`.
- `vc dev` starts the local server for humans only; do not start it to check your work.
- `vc build` builds, `vc deploy` deploys (needs global Vercel CLI). Deployment setup is zero-config Hono (no `vercel.json`); env checklist and migration steps are in `dev/DEPLOYMENT.md`. `.vercelignore` excludes `.env*`, `dev/`, and `tests/` from deploy uploads. Node `>=22.12.0` is required via `package.json` `engines`.

## Docs

`dev/progres.md` records work per phase. `dev/` also holds Draft v1.0 Indonesian specs (`BACKEND-PRD`, `SRS`, `SDD`, `API-SPECIFICATION`, `DATABASE-DESIGN`). They describe the planned modular monolith (Hono + TS + Drizzle + Zod + Neon PostgreSQL, `/api/v1`, ownership/idempotency/revision sync). Many decisions are still `TBD` (conflict resolution, cursor, retention, pooling); do not silently pick one — check with the user before implementing those.

Hono docs: find the page in https://hono.dev/llms.txt, then fetch it with `Accept: text/markdown` (e.g. `curl -H "Accept: text/markdown" https://hono.dev/docs/guides/best-practices`).
