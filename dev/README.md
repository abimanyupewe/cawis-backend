# CAWIS Backend Documentation

Paket dokumentasi awal backend CAWIS. Backend berada di project terpisah dari Flutter, tetapi dapat dikelola dalam satu monorepo.

## Struktur yang disarankan
```text
cawis/
├── apps/
│   ├── mobile/
│   └── backend/
├── packages/contracts/   # opsional
└── docs/backend/
    ├── README.md
    ├── BACKEND-PRD.md
    ├── BACKEND-SRS.md
    ├── BACKEND-SDD.md
    ├── DATABASE-DESIGN.md
    └── API-SPECIFICATION.md
```

## Urutan
1. Review PRD.
2. Finalisasi SRS.
3. Finalisasi database design dan API specification.
4. Implementasikan berdasarkan SDD.
5. Tambahkan test plan dan deployment runbook.

Semua dokumen berstatus Draft v1.0. Hal yang belum diputuskan diberi label TBD.

## Konteks
CAWIS adalah aplikasi personal finance tracker Android dengan pendekatan local-first. SQLite pada perangkat tetap menjadi penyimpanan utama. Backend mendukung autentikasi dan Cloud Sync opsional. Aplikasi harus tetap dapat digunakan untuk fitur inti saat backend tidak tersedia.

## Stack rencana
Hono, TypeScript, Node.js, Drizzle ORM, Zod, Neon PostgreSQL, dan Vercel. Versi package/runtime ditentukan saat bootstrap berdasarkan kompatibilitas aktual.
