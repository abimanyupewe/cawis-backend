# Software Requirements Specification (SRS)
## CAWIS Backend

**Versi:** 1.0 | **Status:** Draft

## 1. Tujuan dan Batas Sistem
SRS ini mendefinisikan kebutuhan backend CAWIS. Backend menyediakan HTTP API untuk autentikasi dan Cloud Sync; backend tidak menggantikan database lokal mobile.

## 2. Terminologi
| Istilah | Definisi |
|---|---|
| Push | Mengirim perubahan lokal ke server |
| Pull | Mengambil perubahan cloud ke perangkat |
| Cursor | Penanda posisi perubahan terakhir |
| Tombstone | Penanda record telah dihapus |
| Idempotency Key | Identitas unik request untuk mencegah duplikasi |
| Revision | Versi record untuk mendeteksi konflik |

## 3. Functional Requirements

### Health
- **FR-HEALTH-001:** Sediakan endpoint health check.
- **FR-HEALTH-002:** Jangan bocorkan detail infrastruktur atau secret pada response.

### Authentication & Authorization
- **FR-AUTH-001:** Validasi identitas pada setiap endpoint privat.
- **FR-AUTH-002:** Ambil user ID dari konteks autentikasi terverifikasi, bukan payload client.
- **FR-AUTH-003:** Tolak request tanpa kredensial valid.
- **FR-AUTH-004:** Batasi akses record berdasarkan pemilik.
- **FR-AUTH-005:** Registrasi/login/refresh/logout mengikuti provider yang dipilih (TBD).

### User
- **FR-USER-001:** Sediakan endpoint profil pengguna terautentikasi.
- **FR-USER-002:** Client tidak boleh mengubah identifier internal atau atribut keamanan yang dikelola server.

### Sync Push
- **FR-SYNC-001:** Terima batch perubahan dari client.
- **FR-SYNC-002:** Setiap operasi membawa entity type, entity ID, operation, schema version, dan metadata revision.
- **FR-SYNC-003:** Validasi struktur dan nilai payload.
- **FR-SYNC-004:** Kaitkan setiap perubahan ke user terautentikasi.
- **FR-SYNC-005:** Dukung create, update, dan delete/tombstone.
- **FR-SYNC-006:** Dukung idempotency.
- **FR-SYNC-007:** Kembalikan hasil per operasi atau hasil batch yang jelas.
- **FR-SYNC-008:** Deteksi revision conflict dan jangan melakukan overwrite diam-diam.

### Sync Pull
- **FR-SYNC-009:** Ambil perubahan setelah cursor.
- **FR-SYNC-010:** Kembalikan cursor berikutnya.
- **FR-SYNC-011:** Sertakan tombstone.
- **FR-SYNC-012:** Batasi jumlah record per batch.
- **FR-SYNC-013:** Pastikan query hanya mengambil data user terautentikasi.

### Data Lifecycle & Observability
- **FR-DATA-001:** Record cloud memiliki identifier stabil.
- **FR-DATA-002:** Record sync memiliki timestamp dan revision.
- **FR-DATA-003:** Penghapusan mengikuti tombstone dan retention policy.
- **FR-DATA-004:** Penghapusan akun menangani seluruh data terkait.
- **FR-OBS-001:** Catat error tanpa payload finansial sensitif secara default.
- **FR-OBS-002:** Setiap request memiliki request/correlation ID.
- **FR-OBS-003:** Jangan log token, password, atau data pribadi berlebihan.

## 4. Nonfunctional Requirements
- **NFR-SEC-001:** HTTPS untuk komunikasi produksi.
- **NFR-SEC-002:** Secret hanya disimpan di environment secret manager/hosting.
- **NFR-SEC-003:** Authorization pada setiap operasi data.
- **NFR-SEC-004:** Input divalidasi di server.
- **NFR-SEC-005:** Token dan payload sensitif tidak ditulis ke log.
- **NFR-SEC-006:** Query mencegah akses lintas user.
- **NFR-SEC-007:** CORS dibatasi sesuai kebutuhan.
- **NFR-SEC-008:** Terapkan rate limit pada endpoint sensitif.
- **NFR-REL-001:** Operasi batch memiliki semantik transaksi yang jelas.
- **NFR-REL-002:** Retry tidak menghasilkan duplikasi.
- **NFR-REL-003:** Kegagalan backend tidak menghapus data lokal.
- **NFR-PER-001:** Sync mendukung cursor/pagination.
- **NFR-PER-002:** Query menggunakan index yang relevan.
- **NFR-MAI-001:** Kode dipisahkan per module/domain.
- **NFR-MAI-002:** Route handler tidak memuat business logic kompleks.
- **NFR-MAI-003:** Migration dan automated test tersedia.

## 5. Business Rules
- **BR-001:** User ID berasal dari token/session yang diverifikasi.
- **BR-002:** Semua query data pengguna dibatasi ownership.
- **BR-003:** Client tidak dapat memilih pemilik record secara arbitrer.
- **BR-004:** Idempotency key dan payload sama tidak menerapkan perubahan dua kali.
- **BR-005:** Key sama dengan payload berbeda ditolak atau dianggap konflik.
- **BR-006:** Revision tidak sesuai menghasilkan conflict result.
- **BR-007:** Delete dipropagasikan melalui tombstone.
- **BR-008:** Backend tidak memverifikasi saldo bank.
- **BR-009:** Model transfer, Pocket, Budget, dan Goal mengikuti kontrak domain CAWIS final.

## 6. Error Format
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

Kode umum: `UNAUTHENTICATED`, `FORBIDDEN`, `VALIDATION_ERROR`, `RESOURCE_NOT_FOUND`, `CONFLICT`, `IDEMPOTENCY_KEY_REUSED`, `RATE_LIMITED`, `INTERNAL_ERROR`.

## 7. Acceptance Criteria
- Endpoint privat menolak request tanpa autentikasi.
- User A tidak dapat mengakses data User B.
- Push valid tersimpan.
- Push berulang tidak menggandakan data.
- Pull mengikuti cursor.
- Tombstone ikut dikirim.
- Konflik revision dapat dikenali.
- Error konsisten dan log aman.

## 8. Open Issues
Provider auth, entity sync awal, cursor format, konflik, atomicity batch, tombstone retention, penghapusan akun, batas payload, dan target performa.
