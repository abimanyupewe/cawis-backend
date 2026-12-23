# CAWIS Backend Endpoints

Daftar endpoint API backend CAWIS beserta request dan response utama.

## Base URL

Production:

```text
https://cawis-backend-coral.vercel.app
```

Base API:

```text
https://cawis-backend-coral.vercel.app/api/v1
```

Local:

```text
http://localhost:3000
```

Dokumentasi interaktif (Scalar):

```text
https://cawis-backend-coral.vercel.app/docs
```

OpenAPI JSON:

```text
https://cawis-backend-coral.vercel.app/openapi.json
```

## Format Response

Response sukses:

```json
{
  "data": {},
  "meta": {
    "request_id": "req_<uuid>"
  }
}
```

Response error:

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

Kode error:

- `UNAUTHENTICATED`
- `FORBIDDEN`
- `VALIDATION_ERROR`
- `RESOURCE_NOT_FOUND`
- `CONFLICT`
- `IDEMPOTENCY_KEY_REUSED`
- `RATE_LIMITED`
- `INTERNAL_ERROR`

## Ringkasan Endpoint

| Method | Path | Auth | Deskripsi |
|---|---|---|---|
| GET | `/health` | Tidak | Status service |
| POST | `/api/v1/auth/register` | Tidak | Registrasi pengguna |
| POST | `/api/v1/auth/login` | Tidak | Login |
| POST | `/api/v1/auth/refresh` | Tidak | Rotasi refresh token |
| POST | `/api/v1/auth/logout` | Tidak | Revoke refresh token |
| GET | `/api/v1/users/me` | Bearer | Profil pengguna saat ini |
| POST | `/api/v1/sync/push` | Bearer + `Idempotency-Key` | Push batch perubahan |
| GET | `/api/v1/sync/changes` | Bearer | Pull perubahan incremental |
| GET | `/docs` | Tidak | UI dokumentasi Scalar |
| GET | `/openapi.json` | Tidak | OpenAPI specification |

Catatan: `GET /` tidak didefinisikan dan mengembalikan `404 RESOURCE_NOT_FOUND`.

## Health

### `GET /health`

Request:

```bash
curl https://cawis-backend-coral.vercel.app/health
```

Response `200`:

```json
{
  "data": { "status": "ok" },
  "meta": { "request_id": "req_..." }
}
```

## Authentication

### `POST /api/v1/auth/register`

Request:

```http
POST /api/v1/auth/register
Content-Type: application/json
```

```json
{
  "email": "user@example.com",
  "password": "minimal8karakter"
}
```

Aturan:

- `email` valid dan maksimal 320 karakter.
- `password` 8 sampai 128 karakter.
- Email dinormalisasi ke lowercase.
- Email duplikat menghasilkan `409 CONFLICT`.

Response `201`:

```json
{
  "data": {
    "user": {
      "id": "uuid",
      "email": "user@example.com"
    },
    "access_token": "jwt",
    "refresh_token": "opaque-token",
    "token_type": "Bearer",
    "expires_in": 900
  },
  "meta": { "request_id": "req_..." }
}
```

### `POST /api/v1/auth/login`

Request sama dengan register.

Response `200`: format sama dengan register. Kredensial salah menghasilkan `401 UNAUTHENTICATED`.

### `POST /api/v1/auth/refresh`

Request:

```json
{
  "refresh_token": "opaque-token"
}
```

Response `200`: user, access token baru, dan refresh token baru.

Refresh token lama langsung tidak berlaku setelah rotasi. Reuse token lama atau token expired menghasilkan `401 UNAUTHENTICATED`.

### `POST /api/v1/auth/logout`

Request:

```json
{
  "refresh_token": "opaque-token"
}
```

Response `200`:

```json
{
  "data": { "success": true },
  "meta": { "request_id": "req_..." }
}
```

Logout bersifat idempoten.

## Users

### `GET /api/v1/users/me`

Header:

```http
Authorization: Bearer <access-token>
```

Response `200`:

```json
{
  "data": {
    "id": "uuid",
    "email": "user@example.com"
  },
  "meta": { "request_id": "req_..." }
}
```

Tanpa token atau token invalid/expired menghasilkan `401 UNAUTHENTICATED`.

## Sync Push

### `POST /api/v1/sync/push`

Header:

```http
Authorization: Bearer <access-token>
Idempotency-Key: <unique-key>
Content-Type: application/json
```

Body:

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
        "category_id": null,
        "type": "EXPENSE",
        "amount": 25000,
        "description": "Makan siang",
        "transaction_date": "2026-12-22T10:00:00Z",
        "source": "mobile"
      }
    }
  ]
}
```

Aturan:

- `schema_version` wajib `1`.
- `operations` berisi 1 sampai 100 operasi.
- `operation_id` dan `entity_id` berupa UUID.
- `operation`: `upsert`, `create`, `update`, atau `delete`.
- `base_revision` minimal `0`; entity baru memakai `0`.
- `payload` wajib untuk create/update/upsert; untuk delete boleh `null` atau tidak dikirim.
- `Idempotency-Key` wajib dan maksimal 255 karakter.
- `user_id` tidak dibaca dari payload; ownership diambil dari token.

Entity type:

- `account`
- `category`
- `transfer_group`
- `transaction`
- `pocket`
- `pocket_transaction`
- `budget`
- `financial_goal`
- `goal_contribution`

Field payload per entity:

| Entity | Field payload |
|---|---|
| `account` | `name`, `account_type`, `provider?`, `initial_balance?` |
| `category` | `name`, `type`, `is_default?` |
| `transfer_group` | `source_account_id`, `destination_account_id`, `amount`, `transfer_date`, `note?` |
| `transaction` | `account_id`, `category_id?`, `type`, `amount`, `description?`, `transaction_date`, `source?` |
| `pocket` | `name`, `description?`, `status?` |
| `pocket_transaction` | `pocket_id`, `type`, `amount`, `reference_id?` |
| `budget` | `category_id`, `name?`, `amount`, `start_date`, `end_date` |
| `financial_goal` | `pocket_id?`, `name`, `description?`, `target_amount`, `deadline?`, `status?` |
| `goal_contribution` | `goal_id`, `amount`, `reference_id?` |

Response `200`:

```json
{
  "data": {
    "results": [
      {
        "operation_id": "uuid",
        "status": "applied",
        "revision": 1
      }
    ]
  },
  "meta": { "request_id": "req_..." }
}
```

Status per operasi:

- `applied` — perubahan diterapkan dan `sync_changes` tercatat.
- `conflict` — `base_revision` tidak sesuai; berisi `current_revision`.
- `rejected` — berisi `error.code`, misalnya `VALIDATION_ERROR`, `FORBIDDEN`, atau `RESOURCE_NOT_FOUND`.

Idempotency:

- `Idempotency-Key` sama dengan payload sama mengembalikan response cached tanpa menerapkan perubahan dua kali.
- `Idempotency-Key` sama dengan payload berbeda menghasilkan `409 IDEMPOTENCY_KEY_REUSED`.

## Sync Pull

### `GET /api/v1/sync/changes`

Header:

```http
Authorization: Bearer <access-token>
```

Query:

- `cursor` opsional, opaque.
- `limit` default `100`, minimal `1`, maksimal `500`.

Request pertama:

```http
GET /api/v1/sync/changes?limit=100
Authorization: Bearer <access-token>
```

Request berikutnya:

```http
GET /api/v1/sync/changes?cursor=<next_cursor>&limit=100
Authorization: Bearer <access-token>
```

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
        "payload": {
          "account_id": "uuid",
          "type": "EXPENSE",
          "amount": 25000,
          "transaction_date": "2026-12-22T10:00:00Z"
        },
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

Catatan:

- Cursor terikat user dan ditandatangani HMAC; cursor dari user lain atau yang dimodifikasi ditolak `400 VALIDATION_ERROR`.
- `sync_changes` tidak menyimpan snapshot payload per perubahan. Pull mengembalikan state entity terkini untuk upsert dan `payload: null` untuk delete.
- Jika ada beberapa perubahan untuk entity yang sama dalam satu halaman pull, client harus memprosesnya berurutan atau melakukan upsert idempoten.
