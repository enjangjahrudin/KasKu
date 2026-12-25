# Arsitektur Sistem — Kasku

Dokumen ini menjelaskan arsitektur teknis **Kasku** berbasis **Opsi A (TypeScript Fullstack — Next.js App Router + PostgreSQL + Prisma)** dengan pola **API-First Modular Monolith** yang mendukung dua mode distribusi sejak hari pertama: **Internal / Lisensi Jual Lepas (`single_tenant`)** dan **SaaS Multi-Tenant (`saas`)**.

---

## 1. Diagram Arsitektur Tingkat Tinggi

```mermaid
flowchart TD
    subgraph Clients["Lapisan Klien"]
        WEB["Desktop Web Browser"]
        PWA["Mobile PWA (Installable)"]
        PUB["Public Invoice Page (/p/inv/token)"]
        EXPO["React Native / Expo (Phase 2)"]
    end

    subgraph App["Next.js App Router (TypeScript)"]
        UI["UI Pages & Components (Tailwind + shadcn/ui)"]
        API["REST API Layer (/api/v1/*) + Zod Validation"]
        MW["Middleware (Auth, RBAC, business_id Scope, Rate Limit)"]
    end

    subgraph Domain["Domain Service Layer (src/server/modules/*)"]
        AUTH["auth & businesses"]
        MASTER["contacts, products, tax_rates, cost_centers"]
        AR["invoices & payments"]
        TR["cashbook & expenses"]
        ACC["accounting (Double-Entry Engine)"]
        RPT["reports & pdf (@react-pdf/renderer)"]
        NOTIF["notifications (Share / Reminder Adapter)"]
    end

    subgraph Infra["Data, Storage & Background"]
        DB[("PostgreSQL (Prisma ORM)")]
        STOR["Object Storage Adapter (Local FS / S3 / R2)"]
        JOB["Job Runner (DB Cron Queue / Optional Redis BullMQ)"]
    end

    subgraph Ext["Integrasi Eksternal (Adapter Pattern)"]
        PG["Payment Gateway (Xendit / Midtrans - P2)"]
        WA["WhatsApp / Email Provider (P2)"]
        EMET["e-Meterai Peruri (P3)"]
    end

    WEB --> UI
    PWA --> UI
    PUB --> UI
    PWA --> API
    EXPO --> API
    UI --> API
    API --> MW
    MW --> AUTH
    MW --> MASTER
    MW --> AR
    MW --> TR
    MW --> RPT
    AR --> ACC
    TR --> ACC
    AR --> NOTIF
    RPT --> DB
    ACC --> DB
    AUTH --> DB
    MASTER --> DB
    AR --> DB
    TR --> DB
    RPT --> STOR
    TR --> STOR
    NOTIF --> JOB
    JOB --> PG
    JOB --> WA
    AR --> EMET
    PG -->|"Webhook (Idempotent)"| API
```

### Mengapa Pola API-First Modular Monolith?
1. **Satu *Source of Truth*:** Seluruh validasi bisnis, penomoran dokumen, dan posting jurnal berada di *domain service layer*. UI Web, PWA, dan aplikasi Expo masa depan tidak menduplikasi logika akuntansi.
2. **Transaksi ACID Mudah & Aman:** Pembuatan invoice + penomoran + pemotongan stok + posting jurnal dieksekusi dalam satu transaksi database PostgreSQL (`prisma.$transaction`).
3. **Biaya Operasional Rendah untuk *Self-Hosted*:** Saat digunakan sendiri atau dijual lepas ke klien, seluruh sistem cukup berjalan dalam **2 container** (`app` + `postgres`), namun tetap bisa diskalakan horizontal saat berubah menjadi SaaS.

---

## 2. Rekomendasi Tech Stack & Alasan Pemilihan

| Lapisan | Teknologi | Peran & Alasan |
| :--- | :--- | :--- |
| **Framework** | Next.js (App Router, TypeScript) | Satu repositori untuk UI responsif, SSR halaman publik invoice, dan REST API `/api/v1/*`. |
| **Styling & UI** | Tailwind CSS + shadcn/ui + Lucide Icons | Komponen konsisten, aksesibel, mudah di-*white-label* lewat CSS variables. |
| **Database & ORM** | PostgreSQL 16 + Prisma ORM | Dukungan penuh transaksi ACID, `DECIMAL(18,2)`, *row-level locking*, dan migrasi terstruktur. |
| **Validasi & Aritmetika** | Zod + `decimal.js` | Validasi input runtime yang dapat dibagi dengan Mobile Expo; kalkulasi uang bebas *floating-point drift*. |
| **Autentikasi** | Auth.js / JWT HttpOnly Session | Mendukung Cookie Session untuk Web/PWA dan Bearer Token untuk Mobile API (Phase 2). |
| **PDF Engine** | `@react-pdf/renderer` | Menghasilkan PDF invoice, kuitansi, dan laporan keuangan secara programatis tanpa butuh Chromium berat. |
| **Grafik Dashboard** | Recharts | Grafik arus kas, tren omzet vs biaya, dan ringkasan aging responsif. |
| **PWA** | Web App Manifest + Service Worker | Dapat diinstal di Android/iOS/Desktop, *shell caching*, offline fallback, dan pengalaman mirip aplikasi native. |
| **Storage** | Interface `StorageProvider` | Implementasi `local` (default *single-tenant*) dan `s3` / Cloudflare R2 (default *SaaS*). |
| **Job Queue** | Interface `JobRunner` | Mode ringan berbasis tabel DB + cron untuk *standalone*; opsi Redis + BullMQ untuk skala SaaS tinggi. |

---

## 3. Struktur Direktori Proyek (Monorepo-Ready)

Struktur ini memungkinkan proyek dimulai sebagai satu aplikasi Next.js yang rapi, namun sangat mudah dipindahkan ke Turborepo (`apps/web`, `apps/mobile`, `packages/shared`) pada Phase 2.

```text
Kasku/
├── PRD.md
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE_ERD.md
│   └── MVP_FLOWS_AND_WIREFRAMES.md
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts                    # Seeder CoA default per preset & owner single-tenant
├── public/
│   ├── manifest.webmanifest       # Konfigurasi PWA
│   ├── sw.js                      # Service worker (shell caching & offline fallback)
│   └── icons/                     # Ikon PWA (192x192, 512x512, maskable)
├── src/
│   ├── app/
│   │   ├── (auth)/                # Login, Register (gated by APP_MODE), Onboarding
│   │   ├── (dashboard)/           # App Shell (Sidebar Desktop + Bottom Nav Mobile)
│   │   │   ├── dashboard/
│   │   │   ├── invoices/
│   │   │   ├── cashbook/
│   │   │   ├── expenses/
│   │   │   ├── contacts/
│   │   │   ├── products/
│   │   │   ├── reports/
│   │   │   └── settings/
│   │   ├── p/inv/[token]/         # Halaman Invoice Publik (SSR, tanpa login)
│   │   ├── api/v1/                # REST API endpoints (JSON, OpenAPI-friendly)
│   │   │   ├── auth/
│   │   │   ├── businesses/
│   │   │   ├── contacts/
│   │   │   ├── products/
│   │   │   ├── tax-rates/
│   │   │   ├── cost-centers/
│   │   │   ├── invoices/
│   │   │   ├── payments/
│   │   │   ├── cash-transactions/
│   │   │   ├── expenses/
│   │   │   ├── accounts/
│   │   │   ├── reports/
│   │   │   ├── uploads/
│   │   │   └── public/invoices/[token]/
│   │   ├── layout.tsx
│   │   └── globals.css            # Token tema white-label (--brand-primary, dll.)
│   ├── components/
│   │   ├── ui/                    # Komponen shadcn/ui
│   │   ├── layout/                # Sidebar, Topbar, BottomNav, QuickActionFAB
│   │   ├── invoices/              # Builder, LivePreview, PDF template
│   │   ├── cashbook/              # Modal cepat Kas Masuk / Keluar / Transfer
│   │   └── reports/               # Tabel laporan & grafik Recharts
│   ├── server/
│   │   ├── db.ts                  # Prisma Client singleton
│   │   ├── config/                # Env schema (APP_MODE, STORAGE_DRIVER, branding)
│   │   ├── lib/
│   │   │   ├── auth.ts            # Verifikasi session/JWT & resolusi active business
│   │   │   ├── rbac.ts            # Matrix izin per role & helper requirePermission()
│   │   │   ├── money.ts           # Helper Decimal.js (round, sum, tax, format IDR)
│   │   │   ├── numbering.ts       # Gap-free sequence generator (FOR UPDATE)
│   │   │   ├── audit.ts           # Penulis audit_logs imutabel
│   │   │   ├── storage/           # LocalStorageProvider & S3StorageProvider
│   │   │   └── errors.ts          # Standard error codes & HTTP mapper
│   │   └── modules/
│   │       ├── auth/
│   │       ├── businesses/        # Termasuk preset seeding (SERVICE/TRADING/FNB/PROJECT/MICRO)
│   │       ├── contacts/
│   │       ├── products/
│   │       ├── invoices/
│   │       ├── payments/
│   │       ├── cashbook/
│   │       ├── expenses/
│   │       ├── accounting/        # Double-Entry Engine (postEntry, voidEntry, lockCheck)
│   │       ├── reports/           # Query agregasi Laba Rugi, Arus Kas, Aging, Neraca
│   │       ├── pdf/               # Render PDF invoice, kuitansi, & laporan
│   │       └── notifications/     # WhatsApp deep-link builder & email/WA API adapter
│   └── shared/                    # Siap diekstrak ke packages/shared untuk Expo Mobile
│       ├── schemas/               # Skema Zod request/response
│       ├── types/                 # Enum & DTO TypeScript
│       └── constants/             # Preset bisnis, modul, & label status
├── docker-compose.yml             # Paket deploy mandiri (single_tenant)
└── Dockerfile
```

---

## 4. Desain Dual-Mode Deployment (`single_tenant` vs `saas`)

Aplikasi dikendalikan melalui variabel lingkungan tervalidasi di `src/server/config/env.ts`:

```env
# Mode Aplikasi: "single_tenant" (internal / jual lepas) | "saas" (multi-tenant publik)
APP_MODE=single_tenant
ALLOW_PUBLIC_SIGNUP=false

# White-Label Branding Default (dapat ditimpa per bisnis di Pengaturan)
APP_NAME="Kasku"
APP_LOGO_URL="/icons/icon-192.png"
APP_PRIMARY_COLOR="#0F766E"

# Database & Storage
DATABASE_URL="postgresql://user:pass@localhost:5432/kasku"
STORAGE_DRIVER="local" # "local" | "s3"
LOCAL_UPLOAD_DIR="./uploads"
```

### Perilaku Sistem Berdasarkan `APP_MODE`
| Fitur | `single_tenant` | `saas` |
| :--- | :--- | :--- |
| **Endpoint Registrasi Publik** | Diblokir (`403`) bila `ALLOW_PUBLIC_SIGNUP=false`. User baru dibuat lewat undangan `OWNER`. | Aktif dengan verifikasi email/OTP & pembuatan tenant otomatis. |
| **Penyiapan Awal** | `seed.ts` membuat akun `OWNER` pertama dan mengarahkan ke wizard preset bisnis. | Setiap pendaftar baru menjadi `OWNER` di workspace bisnis barunya. |
| **Multi-Business Internal** | Tetap aktif! Pemilik bisnis bisa mengelola beberapa unit usaha/cabang dalam 1 instalasi. | Aktif sesuai kuota paket langganan tenant (`plan_code`). |
| **White-Labeling** | Tema, nama aplikasi, & logo diambil dari ENV/konfigurasi global → cocok untuk dijual lepas. | Branding global tetap milik platform; logo & warna invoice milik tiap tenant. |
| **Infrastruktur** | Docker Compose (`app` + `postgres` + volume `./uploads`). | Cloud terkelola + Object Storage S3/R2 + Redis opsional + monitoring. |

---

## 5. Keamanan Multi-Tenant, RBAC & Audit Trail

### 5.1 Isolasi Data Wajib (`business_id` Scoping)
Setiap permintaan API terproteksi melewati helper konteks `requireBusinessContext(req, permission)`:
1. Memvalidasi identitas pengguna (Session Cookie atau Bearer JWT untuk API mobile).
2. Membaca `businessId` aktif (dari header `X-Business-Id` atau session) dan memverifikasi keanggotaan aktif (`status = ACTIVE`) di tabel `business_members`.
3. Mengecek apakah `role` anggota memiliki izin yang diminta sesuai matriks RBAC.
4. Menyuntikkan `businessId` ke seluruh kueri domain service—**tidak pernah** menerima `business_id` mentah dari *request body* untuk operasi tulis/baca data.
5. Menolak akses lintas bisnis dengan `403`/`404` seragam agar tidak membocorkan keberadaan resource tenant lain.

*(Penguatan Opsional untuk SaaS Skala Besar)*: Mengaktifkan PostgreSQL **Row-Level Security (RLS)** dengan `SET LOCAL app.current_business_id = ...` sebagai lapisan pertahanan kedua (*defense-in-depth*).

### 5.2 Matriks Izin RBAC
| Aksi / Modul | `OWNER` | `FINANCE` | `STAFF` | `VIEWER` |
| :--- | :---: | :---: | :---: | :---: |
| Kelola Pengaturan Bisnis & Branding | ✅ | ❌ | ❌ | ❌ |
| Kelola Anggota Tim & Role | ✅ | ❌ | ❌ | ❌ |
| Tutup Buku (`lock_date`) | ✅ | ❌ | ❌ | ❌ |
| Master Kontak & Produk/Jasa | ✅ | ✅ | Lihat / Tambah | Lihat |
| Buat & Kirim Invoice / Quotation | ✅ | ✅ | ✅ | Lihat |
| Void Invoice / Pembayaran / Transaksi Kas | ✅ | ✅ *(sesuai kebijakan)* | ❌ | ❌ |
| Catat Pembayaran Masuk & Pelunasan Utang | ✅ | ✅ | ❌ | Lihat |
| Catat Kas Masuk / Kas Keluar / Biaya | ✅ | ✅ | ✅ *(draf/terbatas)* | Lihat |
| Transfer Antar Rekening Kas/Bank | ✅ | ✅ | ❌ | Lihat |
| Lihat Laba Rugi, Arus Kas, Neraca, Jurnal | ✅ | ✅ | ❌ | ✅ |
| Ekspor Laporan & PDF | ✅ | ✅ | PDF Invoice saja | ✅ |
| Lihat `audit_logs` | ✅ | Terbatas | ❌ | ✅ |

### 5.3 Keamanan Halaman Publik Invoice (`/p/inv/[token]`)
- `public_token` dibuat menggunakan CSPRNG minimal 32 byte acak (URL-safe base64 / UUID v4 panjang), tidak dapat ditebak dari nomor invoice berurutan.
- Hanya menampilkan data invoice yang diizinkan untuk klien (tidak membocorkan margin, akun CoA, maupun catatan internal).
- Endpoint dilindungi *rate limiting* dan header `X-Robots-Tag: noindex, nofollow`.

---

## 6. Invarian Mesin Akuntansi (*Double-Entry Engine*)

Modul `src/server/modules/accounting` bertanggung jawab atas seluruh integritas pembukuan dengan 6 aturan ketat (*invariants*):

1. **Transaksi Atomik (`prisma.$transaction`):** Perubahan status dokumen (`DRAFT` → `SENT`/`PAID`), penomoran, penyesuaian stok, dan pembuatan baris `journal_entries` + `journal_lines` wajib berada dalam satu transaksi database. Bila salah satu gagal, seluruh perubahan di-*rollback*.
2. **Keseimbangan Wajib (*Zero-Imbalance Assertion*):** Sebelum menyimpan `journal_entries` berstatus `POSTED`, mesin menghitung ulang menggunakan `Decimal.js` dan memastikan:
   - Minimal terdapat 2 baris `journal_lines`
   - Setiap baris memiliki tepat satu sisi positif (`debit > 0` ATAU `credit > 0`, tidak keduanya nol dan tidak bernilai negatif)
   - `SUM(debit) === SUM(credit)` tepat sampai 2 desimal (`0.00`).
3. **Penomoran Dokumen Tanpa Celah (*Gap-Free Numbering*):** Menggunakan tabel `number_sequences` dengan `SELECT ... FROM number_sequences WHERE ... FOR UPDATE` di dalam transaksi DB sehingga dua permintaan bersamaan tidak pernah menghasilkan nomor duplikat.
4. **Imutabilitas & Jurnal Pembalik (*Void / Reversal*):** Transaksi berstatus `POSTED` tidak pernah dihapus dengan `DELETE`. Operasi *void*:
   - Menandai entri asli dengan `status = 'VOID'` (bila kebijakan bisnis menampilkannya dicoret)
   - Membuat entri pembalik baru dengan `debit` dan `credit` tertukar serta `reversed_entry_id` merujuk ke entri asli
   - Menolak void apabila masih ada pembayaran aktif yang dialokasikan (harus void pembayaran terlebih dahulu).
5. **Penjagaan Periode Tutup Buku (`lock_date`):** Setiap posting/void dengan `entry_date <= business.lock_date` ditolak dengan kode error `PERIOD_LOCKED`.
6. **Idempotensi:** Endpoint pembuatan pembayaran dan webhook *payment gateway* masa depan wajib mendukung `idempotency_key` (disimpan dengan *unique constraint* di database) agar *retry* jaringan tidak pernah mencatat pembayaran ganda.

---

## 7. Strategi PWA & Pengalaman Mobile-First

1. **Web App Manifest (`public/manifest.webmanifest`):**
   - `display: "standalone"`, orientasi adaptif, ikon *maskable* 192px & 512px, `theme_color` sesuai brand white-label.
   - *Shortcuts* langsung di ikon HP: **"Buat Invoice"**, **"Catat Kas"**, dan **"Catat Biaya"**.
2. **Strategi Caching Service Worker (`public/sw.js`):**
   - **App Shell & Aset Statis (`_next/static`, ikon, font):** *Cache-First / Stale-While-Revalidate* agar pembukaan aplikasi instan di jaringan seluler.
   - **API Data Keuangan (`/api/v1/*`):** *Network-First* dengan *offline banner* jelas. Tidak menampilkan data saldo lama seolah-olah *real-time* saat offline.
   - **Halaman Publik Invoice (`/p/inv/*`):** *Network-Only* agar status lunas/belum lunas selalu akurat.
   - **Draft Form Lokal (opsional di PWA):** Menyimpan draf form invoice/kas sementara di `IndexedDB` agar tidak hilang jika koneksi terputus di tengah pengisian.
3. **Integrasi Native Web APIs:**
   - **Kamera Langsung:** `<input type="file" accept="image/*" capture="environment" />` + kompresi gambar di browser (maks. ~1 MB) sebelum unggah ke `/api/v1/uploads`.
   - **WhatsApp & Berbagi Native:** Menggunakan `navigator.share()` (Web Share API) bila didukung browser HP; *fallback* otomatis ke tautan `https://wa.me/{nomor}?text={pesan_terformat}` lengkap dengan link `/p/inv/[token]`.
   - **Install Prompt:** Banner halus "Pasang Kasku di Layar Utama" yang muncul setelah pengguna berhasil membuka dashboard/invoice (mendukung instruksi *Add to Home Screen* khusus iOS Safari).

---

## 8. Strategi Integrasi Masa Depan (Adapter Pattern)

Agar Phase 2 & 3 dapat ditambahkan tanpa merusak inti aplikasi, modul eksternal disembunyikan di balik antarmuka TypeScript:

| Adapter | Implementasi MVP (Phase 1) | Implementasi Phase 2 / 3 |
| :--- | :--- | :--- |
| `StorageProvider` | `LocalStorageProvider` (`./uploads`) | `S3StorageProvider` (AWS S3 / Cloudflare R2 / MinIO) |
| `NotificationProvider` | `ManualShareProvider` (`wa.me` + `mailto:` + salin tautan) | `WhatsAppApiProvider` (Fonnte/Qontak/Meta) + `Resend/SMTP Email` |
| `PaymentGatewayProvider` | `ManualBankTransferProvider` (info rekening + konfirmasi manual) | `XenditProvider` & `MidtransProvider` (QRIS, VA, E-Wallet, Kartu Kredit) |
| `DocumentStampProvider` | `NoneStampProvider` | `PeruriEmeteraiProvider` (Phase 3) |
| `ReceiptOcrProvider` | `NoneOcrProvider` | `VisionOcrProvider` (Phase 3) |

---

## 9. Strategi Testing & Observability

- **Unit Test (Vitest):** Fokus wajib pada `money.ts` (aritmetika desimal, diskon, PPN/PPh 23), `accounting` (*balanced assertion*, matriks jurnal, void/reversal, `lock_date`), dan `numbering.ts`.
- **Integration Test (PostgreSQL Test DB):** Uji alur ujung-ke-ujung (buat invoice → partial payment → pelunasan → verifikasi agregasi Laba Rugi & Arus Kas) serta uji isolasi `business_id` antar tenant.
- **E2E Test (Playwright):** Uji jalur kritis pada viewport desktop (`1440x900`) dan mobile (`390x844`).
- **Logging Terstruktur:** Log JSON (`pino`) berisi `requestId`, `businessId`, `userId`, durasi API, tanpa pernah mencatat password, token, atau data sensitif pembayaran.
- **Endpoint Health Check:** `GET /api/v1/health` memverifikasi status aplikasi dan konektivitas PostgreSQL untuk Docker/load balancer.
