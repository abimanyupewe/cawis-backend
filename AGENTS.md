# AGENTS.md

Hono app on Vercel. `src/index.ts` default-exports the Hono app; Vercel runs it as the function. Currently a starter stub (`GET /` only); no DB, auth, Drizzle, Zod, or tests are wired yet.

## Repo state

- Package manager: npm (`package-lock.json`). Ignore `pnpm-workspace.yaml`; there is no pnpm lockfile.
- No npm scripts. Typecheck with `npx tsc --noEmit` (currently passes).
- No test, lint, or formatter config.
- Parent Flutter app lives at `../cawis`; this backend is a separate project.
- No `.git` directory here (do not rely on git-based tooling like `hono diff`).

## Commands

- `npm install`
- `npx hono --help`; use the Hono CLI (`hono request <path>`, `hono routes`, `hono batch -`) to check changes instead of starting a dev server. It prints JSON to stdout.
- `vc dev` starts the local server for humans only; do not start it to check your work.
- `vc build` builds, `vc deploy` deploys (needs global Vercel CLI).

## Docs

`dev/` holds Draft v1.0 Indonesian specs (`BACKEND-PRD`, `SRS`, `SDD`, `API-SPECIFICATION`, `DATABASE-DESIGN`). They describe the planned modular monolith (Hono + TS + Drizzle + Zod + Neon PostgreSQL, `/api/v1`, ownership/idempotency/revision sync). Many decisions are still `TBD` (auth provider, conflict resolution, cursor, retention, pooling); do not silently pick one — check with the user before implementing those.

Hono docs: find the page in https://hono.dev/llms.txt, then fetch it with `Accept: text/markdown` (e.g. `curl -H "Accept: text/markdown" https://hono.dev/docs/guides/best-practices`).
