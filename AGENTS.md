# AGENTS.md

Hono app on Vercel. `src/index.ts` default-exports the Hono app; Vercel runs it as the function. Currently a starter stub (`GET /` only); no DB, auth, Drizzle, or Zod are wired yet. Auth decision: self-managed JWT + refresh tokens on Neon PostgreSQL.

## Repo state

- Package manager: npm (`package-lock.json`). Ignore `pnpm-workspace.yaml`; there is no pnpm lockfile.
- Scripts: `npm run typecheck` (`tsc --noEmit`) and `npm test` (Vitest). No lint or formatter configured.
- `tests/` and `vitest.config.ts` are included in `tsconfig.json`, so `rootDir` is `.`.
- `.env.example` documents required env vars; real `.env` is gitignored.
- Parent Flutter app lives at `../cawis`; this backend is a separate project.
- Never auto-commit or auto-merge; work stays in the working tree for the user to commit. Merge target is `dev`.

## Commands

- `npm install`
- `npm run typecheck`, `npm test`
- `npx hono --help`; use the Hono CLI (`hono request <path>`, `hono routes`, `hono batch -`) to check changes instead of starting a dev server. It prints JSON to stdout.
- `vc dev` starts the local server for humans only; do not start it to check your work.
- `vc build` builds, `vc deploy` deploys (needs global Vercel CLI).

## Docs

`dev/progres.md` records work per phase. `dev/` also holds Draft v1.0 Indonesian specs (`BACKEND-PRD`, `SRS`, `SDD`, `API-SPECIFICATION`, `DATABASE-DESIGN`). They describe the planned modular monolith (Hono + TS + Drizzle + Zod + Neon PostgreSQL, `/api/v1`, ownership/idempotency/revision sync). Many decisions are still `TBD` (conflict resolution, cursor, retention, pooling); do not silently pick one — check with the user before implementing those.

Hono docs: find the page in https://hono.dev/llms.txt, then fetch it with `Accept: text/markdown` (e.g. `curl -H "Accept: text/markdown" https://hono.dev/docs/guides/best-practices`).
