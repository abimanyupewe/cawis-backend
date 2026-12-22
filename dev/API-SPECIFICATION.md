# API Specification
## CAWIS Backend — API v1

**Versi:** 1.0 | **Status:** Draft | **Base path:** `/api/v1`

## 1. Konvensi
Request privat menggunakan mekanisme autentikasi provider terpilih. Header umum:
- `Content-Type: application/json`
- `Authorization: Bearer <access-token>` bila provider memakai bearer token
- `Idempotency-Key: <unique-key>` untuk operasi yang memerlukan idempotency

Success:
```json
{
  "data": {},
  "meta": {"request_id": "req_example"}
}
```

Error:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request payload is invalid.",
    "request_id": "req_example",
    "details": []
  }
}
```

## 2. Health
`GET /health` — publik.
```json
{"data":{"status":"ok"}}
```
Jangan mengembalikan secret atau detail internal.

## 3. User
`GET /users/me` — privat. Mengembalikan profil berdasarkan user terautentikasi.
```json
{
  "data": {
    "id": "user-uuid",
    "email": "user@example.com"
  }
}
```

## 4. Authentication
Register/login/refresh/logout belum ditetapkan karena provider autentikasi masih TBD. Jika memakai identity provider eksternal, mobile berinteraksi dengan provider dan backend memverifikasi access token. Jika auth dikelola sendiri, perlu desain password hashing, reset, refresh-token rotation, dan session revocation.

## 5. Sync Push
`POST /sync/push` — privat.

Request konseptual:
```json
{
  "schema_version": 1,
  "operations": [
    {
      "operation_id": "operation-uuid",
      "entity_type": "transaction",
      "entity_id": "entity-uuid",
      "operation": "upsert",
      "base_revision": 2,
      "payload": {
        "type": "EXPENSE",
        "amount": 25000,
        "transaction_date": "2026-12-22T10:00:00Z"
      }
    }
  ]
}
```

Response konseptual:
```json
{
  "data": {
    "results": [
      {
        "operation_id": "operation-uuid",
        "status": "applied",
        "revision": 3
      }
    ]
  },
  "meta": {"request_id": "req_example"}
}
```

Status operasi: `applied`, `already_applied`, `conflict`, `rejected`.

Server mengambil user ownership dari autentikasi, bukan payload.

## 6. Sync Pull
`GET /sync/changes?cursor=<opaque-cursor>&limit=100` — privat.

Response konseptual:
```json
{
  "data": {
    "changes": [
      {
        "sequence": 120,
        "entity_type": "transaction",
        "entity_id": "entity-uuid",
        "operation": "upsert",
        "revision": 3,
        "payload": {"type": "EXPENSE", "amount": 25000},
        "changed_at": "2026-12-22T10:05:00Z"
      },
      {
        "sequence": 121,
        "entity_type": "pocket",
        "entity_id": "pocket-uuid",
        "operation": "delete",
        "revision": 4,
        "payload": null,
        "changed_at": "2026-12-22T10:06:00Z"
      }
    ],
    "next_cursor": "opaque-next-cursor",
    "has_more": false
  }
}
```

Cursor harus opaque dan terikat user. Perubahan diurutkan konsisten.

## 7. HTTP Status
| Status | Penggunaan |
|---|---|
| 200 | Berhasil |
| 201 | Resource dibuat |
| 400 | Payload/parameter tidak valid |
| 401 | Tidak terautentikasi |
| 403 | Tidak memiliki izin |
| 404 | Tidak ditemukan |
| 409 | Konflik |
| 413 | Payload terlalu besar |
| 422 | Data tidak dapat diproses |
| 429 | Rate limit |
| 500 | Kesalahan internal |

## 8. Security
- Jangan percaya `user_id` dari client.
- Semua endpoint privat memerlukan autentikasi.
- Query dibatasi user context.
- Validasi menggunakan Zod.
- Batasi ukuran body dan batch.
- Jangan log token atau payload finansial lengkap.
- Batasi CORS.
- Terapkan rate limit.

## 9. Open Decisions
Provider/token, batas batch, atomic batch vs partial success, cursor format/expiry, payload setiap entity, detail conflict, idempotency retention, compatibility versi mobile.
