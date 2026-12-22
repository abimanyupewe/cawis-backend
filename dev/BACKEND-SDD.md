# Software Design Description (SDD)
## CAWIS Backend

**Versi:** 1.0 | **Status:** Draft | **Path:** `apps/backend`

## 1. Arsitektur
Hono menangani HTTP routing dan middleware. Application service mengatur use case. Domain layer memuat aturan ownership, idempotency, revision, dan lifecycle. Infrastructure menggunakan Drizzle untuk PostgreSQL/Neon.

```text
CAWIS Mobile
    | HTTPS/JSON
    v
Hono Router
    -> Middleware (request ID, CORS, auth, error)
    -> Route handlers
    -> Application services
    -> Domain rules
    -> Repository
    -> Drizzle
    -> Neon PostgreSQL
```

## 2. Keputusan Arsitektur
| ID | Keputusan | Alasan |
|---|---|---|
| ADR-001 | Backend project terpisah | Dependency dan deployment independen |
| ADR-002 | Monorepo | Perubahan lintas komponen terkoordinasi |
| ADR-003 | Hono + TypeScript | API modular |
| ADR-004 | Modular monolith | Kompleksitas operasional lebih rendah |
| ADR-005 | Drizzle ORM | Schema dan query terstruktur |
| ADR-006 | Zod | Runtime validation |
| ADR-007 | Neon PostgreSQL | Database cloud |
| ADR-008 | Vercel | Target hosting |

## 3. Struktur Project
```text
apps/backend/
├── src/
│   ├── app.ts
│   ├── index.ts
│   ├── config/
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   └── sync/
│   ├── shared/
│   │   ├── errors/
│   │   ├── middleware/
│   │   └── utils/
│   └── infrastructure/
│       └── database/
│           ├── client.ts
│           ├── schema/
│           └── repositories/
├── drizzle/
├── tests/
├── drizzle.config.ts
├── package.json
├── tsconfig.json
└── .env.example
```

## 4. Layer Responsibilities
- HTTP: route, parameter/body, schema validation, HTTP response.
- Application: use case, orchestration, transaction boundary.
- Domain: ownership, revision, conflict, idempotency.
- Infrastructure: Drizzle, PostgreSQL, auth adapter, repository.

## 5. Middleware
Urutan yang disarankan: request ID, CORS, security headers, global error handler, rate limit bila sesuai, authentication pada route privat, authorization pada service/repository. CORS bukan autentikasi.

## 6. Authentication
Provider belum diputuskan. Gunakan adapter agar provider dapat diganti. Kontrak konseptual:
```ts
type AuthenticatedUser = {
  id: string;
  email?: string;
};

interface AuthProvider {
  verifyAccessToken(token: string): Promise<AuthenticatedUser>;
}
```
Jangan membuat sistem password/token sendiri sebelum kebutuhan dan desain keamanannya ditetapkan.

## 7. Sync Design
### Push
1. Client mengirim batch.
2. Middleware memverifikasi user.
3. Zod memvalidasi payload.
4. Service memeriksa idempotency.
5. Ownership dan revision diperiksa.
6. Repository menerapkan perubahan.
7. Server mencatat revision/change sequence.
8. Server mengembalikan hasil per operasi.

### Pull
1. Client mengirim cursor.
2. Server memverifikasi user.
3. Server mengambil perubahan milik user setelah cursor.
4. Perubahan diurutkan deterministik.
5. Server mengembalikan data dan next cursor.

Cursor sebaiknya opaque dan terikat user.

### Idempotency
Simpan user_id, key, request_hash, status/response, created_at, dan expiry bila diperlukan. Unique constraint `(user_id, idempotency_key)`.

### Conflict
Gunakan revision. Jika base revision client tertinggal, jangan overwrite diam-diam. Kembalikan conflict result. Strategi penyelesaian final TBD.

## 8. API Versioning
Gunakan prefix `/api/v1`. Breaking changes harus melalui versi baru atau compatibility plan.

## 9. Error Handling
Petakan error ke status HTTP stabil: 400 validation, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict, 429 rate limit, 500 internal. Jangan kirim stack trace ke production.

## 10. Configuration
Contoh placeholder:
```env
NODE_ENV=
PORT=
DATABASE_URL=
AUTH_PROVIDER=
AUTH_ISSUER=
AUTH_AUDIENCE=
CORS_ORIGINS=
```
Jangan commit secret. Nama aktual mengikuti provider dan deployment final.

## 11. Testing
Unit: schema, sync service, idempotency, revision, ownership, error mapping.
Integration: PostgreSQL, auth middleware, push/pull, rollback, constraints, isolation.
Security: akses lintas user, token invalid, replay, key reuse payload berbeda, oversized batch, rate limit.

## 12. Deployment
Target Vercel Node.js runtime. Verifikasi kompatibilitas Hono, Neon driver, pooling, dan runtime. Migration dijalankan melalui release/deployment process terkontrol, bukan pada setiap request.

## 13. Open Decisions
Auth provider, driver/pooling, schema sync, atomic batch vs per-item, cursor, conflict resolution, tombstone retention, deletion policy, rate limits, monitoring.
