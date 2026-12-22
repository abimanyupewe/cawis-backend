# Product Requirements Document (PRD)
## CAWIS Backend

**Versi:** 1.0 | **Status:** Draft | **Project:** `apps/backend`

## 1. Ringkasan
CAWIS Backend menyediakan layanan autentikasi pengguna dan sinkronisasi data antara aplikasi CAWIS Mobile dan penyimpanan cloud. Backend adalah komponen pendukung, bukan ketergantungan untuk seluruh aktivitas aplikasi.

## 2. Masalah
Data utama CAWIS disimpan lokal. Pengguna yang memilih Cloud Sync membutuhkan layanan untuk menyimpan salinan data, mengambil perubahan lintas perangkat, dan menjaga keamanan serta konsistensi data.

## 3. Visi dan Tujuan
Menyediakan backend yang aman, modular, dan andal untuk Cloud Sync tanpa menghilangkan prinsip local-first.

Tujuan:
- Menyediakan autentikasi dan identitas pengguna.
- Menyediakan API push dan pull perubahan.
- Menjamin isolasi data antar-pengguna.
- Mendukung retry dan idempotency.
- Memvalidasi payload di server.
- Menyediakan logging dan diagnosis error.

## 4. Non-Goals
Backend tidak menggantikan SQLite, tidak melakukan transfer uang/pembayaran, tidak terhubung langsung ke sistem bank, tidak membaca notifikasi Android, dan tidak menjadi syarat untuk pencatatan transaksi manual.

## 5. Aktor
| Aktor | Keterangan |
|---|---|
| CAWIS Mobile | Client API |
| Registered User | Pemilik data cloud |
| Backend | Validasi, proses, dan penyimpanan |
| PostgreSQL | Database cloud |

## 6. Ruang Lingkup
### Must Have
- Health check.
- Autentikasi dan authorization.
- User identity dan data ownership.
- Sync push dan pull.
- Idempotency.
- Revision/conflict detection.
- Tombstone untuk propagasi penghapusan.
- Validasi payload.
- Database migration.
- Error response standar.
- Logging aman.

### Should Have
- Cursor-based incremental sync.
- Rate limiting.
- OpenAPI documentation.
- Integration test.
- Metadata audit operasi penting.

### Post-MVP
- Admin dashboard.
- Multi-device management lanjutan.
- Conflict resolution UI.
- Export data cloud.
- Push notification server-side.

## 7. Prinsip
- Local-first: mobile tetap berfungsi offline.
- Cloud Sync opt-in.
- Privacy dan ownership per user.
- Retry aman dari duplikasi.
- Penghapusan dipropagasikan melalui tombstone.
- Backend tidak mengklaim memverifikasi saldo bank.

## 8. Metrik Keberhasilan
- User hanya dapat mengakses datanya.
- Retry tidak membuat operasi ganda.
- Pull mengambil perubahan setelah cursor.
- Backend outage tidak menghilangkan data lokal.
- Error API konsisten.
- Migration dapat diuji pada database baru dan versi sebelumnya.

Target availability, latency, dan kapasitas masih TBD.

## 9. Risiko
| Risiko | Mitigasi |
|---|---|
| Konflik lintas perangkat | Revision dan conflict policy |
| Retry menghasilkan duplikasi | Idempotency key dan unique constraint |
| Akses lintas user | Authorization pada setiap query |
| Perubahan schema | Schema versioning |
| Backend tidak tersedia | Queue lokal dan retry |
| Penghapusan tidak tersinkron | Tombstone dan retention policy |

## 10. Open Decisions
- Provider autentikasi.
- Entity yang disinkronkan pada fase pertama.
- Strategi konflik.
- Kebijakan retensi dan penghapusan akun.
- Target performa.
- Enkripsi data sensitif di database.

## 11. Acceptance Criteria
1. Health check tersedia.
2. Endpoint privat membutuhkan autentikasi.
3. User tidak dapat mengakses data user lain.
4. Push dan pull berfungsi.
5. Retry aman dari duplikasi.
6. Delete dapat dipropagasikan.
7. Konflik terdeteksi.
8. Error response konsisten.
9. Migration dan automated tests tersedia.
10. Mobile tetap berfungsi ketika backend offline.
