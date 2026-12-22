# Database Design
## CAWIS Backend — PostgreSQL

**Versi:** 1.0 | **Status:** Draft | **ORM:** Drizzle

## 1. Prinsip
- Setiap data domain memiliki ownership user.
- UUID sebagai identifier.
- Nominal Rupiah menggunakan BIGINT.
- Timestamp menggunakan timestamptz.
- Record sync memiliki revision.
- Penghapusan dipropagasikan dengan tombstone.
- Idempotency dicatat di server.
- Data tidak boleh diakses lintas user.

## 2. Entitas Konseptual

### users
`id UUID PK`, `auth_subject TEXT UNIQUE`, `email TEXT NULL`, `created_at`, `updated_at`.

Jika autentikasi menggunakan identity provider eksternal, jangan menyimpan password di tabel ini.

### accounts
`id UUID PK`, `user_id UUID FK`, `name`, `account_type`, `provider NULL`, `initial_balance BIGINT`, `revision BIGINT`, `created_at`, `updated_at`, `deleted_at NULL`.

### categories
`id UUID PK`, `user_id UUID FK`, `name`, `type`, `is_default BOOLEAN`, `revision`, `created_at`, `updated_at`, `deleted_at NULL`.

### transfer_groups
`id UUID PK`, `user_id UUID FK`, `source_account_id UUID`, `destination_account_id UUID`, `amount BIGINT`, `transfer_date TIMESTAMPTZ`, `note NULL`, `revision`, timestamps, `deleted_at NULL`.

### transactions
`id UUID PK`, `user_id UUID FK`, `account_id UUID`, `category_id UUID NULL`, `type`, `amount BIGINT`, `description NULL`, `transaction_date TIMESTAMPTZ`, `source`, `revision`, timestamps, `deleted_at NULL`.

### pockets
`id UUID PK`, `user_id UUID FK`, `name`, `description NULL`, `status`, `revision`, timestamps, `deleted_at NULL`.

### pocket_transactions
`id UUID PK`, `user_id UUID FK`, `pocket_id UUID`, `type`, `amount BIGINT`, `reference_id UUID NULL`, `revision`, `created_at`, `deleted_at NULL`.

### budgets
`id UUID PK`, `user_id UUID FK`, `category_id UUID`, `name NULL`, `amount BIGINT`, `start_date DATE`, `end_date DATE`, `revision`, timestamps, `deleted_at NULL`.

### financial_goals
`id UUID PK`, `user_id UUID FK`, `pocket_id UUID NULL`, `name`, `description NULL`, `target_amount BIGINT`, `deadline DATE NULL`, `status`, `revision`, timestamps, `deleted_at NULL`.

### goal_contributions
`id UUID PK`, `user_id UUID FK`, `goal_id UUID`, `amount BIGINT`, `reference_id UUID NULL`, `revision`, `created_at`, `deleted_at NULL`.

### sync_changes
`sequence BIGSERIAL`, `user_id UUID`, `entity_type`, `entity_id UUID`, `operation`, `revision BIGINT`, `changed_at TIMESTAMPTZ`.

### idempotency_records
`id UUID PK`, `user_id UUID`, `idempotency_key TEXT`, `request_hash TEXT`, `response_status INTEGER`, `response_body JSONB`, `created_at`, `expires_at NULL`.
Unique: `(user_id, idempotency_key)`.

## 3. Ownership
Semua tabel domain harus memiliki `user_id`. Foreign key biasa belum tentu menjamin parent dan child dimiliki user yang sama. Pertimbangkan composite unique key `(user_id, id)` dan composite foreign key `(user_id, parent_id)`, atau validasi ownership ketat di service/repository ditambah constraint database.

## 4. Index
- `(user_id, updated_at)`
- `(user_id, transaction_date)`
- `(user_id, account_id, transaction_date)`
- `(user_id, category_id, transaction_date)`
- `(user_id, sequence)` pada change log
- unique `(user_id, idempotency_key)`
- `(user_id, deleted_at)`

Finalisasi berdasarkan query aktual dan EXPLAIN ANALYZE.

## 5. Migration
Gunakan Drizzle Kit. Commit migration ke repository. Production migration dijalankan pada release process terkontrol. Uji database kosong dan versi sebelumnya. Hindari schema push tidak terkontrol di production.

## 6. Retention
Tombstone harus disimpan cukup lama agar perangkat yang offline dapat menerima penghapusan. Durasi TBD. Penghapusan akun harus menangani profil, seluruh data domain, idempotency, dan metadata sesuai kebijakan retensi.

## 7. Open Decisions
Field cloud final, change log payload vs reference, tombstone retention, account deletion, backup/restore, composite FK strategy, batas payload.
