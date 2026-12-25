# Kasku — Invoicing, Kas, Akuntansi & Laporan Keuangan

**Kasku** adalah aplikasi manajemen keuangan bisnis berbasis **Web Responsive + PWA** (siap di-install di ponsel) dengan arsitektur **API-first** (`/api/v1/*`) dan mesin akuntansi *double-entry* berpresisi tinggi (`DECIMAL(18,2)` / `decimal.js`). Terinspirasi dari kemudahan alur [Paper.id](https://www.paper.id/), Kasku dirancang untuk berbagai jenis usaha melalui **5 preset otomatis** dan mendukung **Dual-Mode Deployment** (pemakaian internal/jual lepas *white-label* maupun *multi-tenant* SaaS publik).

---

## Ringkasan Fitur (Phase 1A – Phase 3)

### 1. Multi-Preset Jenis Usaha
Saat onboarding, bisnis dapat memilih salah satu preset berikut yang otomatis membentuk *Chart of Accounts* (COA), tarif pajak, dan modul aktif:
- `SERVICE` — Usaha Jasa, Agensi, Konsultan, Freelancer
- `TRADING` — Perdagangan, Distributor, Toko, Reseller
- `FNB` — Kuliner, Kafe, Restoran, Katering
- `PROJECT` — Kontraktor, Event Organizer, Konstruksi (*Cost Center / Proyek*)
- `MICRO` — UMKM / Usaha Mikro (sederhana & cepat dipakai)

### 2. Operasional Bisnis & Penjualan
- **Invoice & Quotation**: Penomoran otomatis aman konkurensi (`SELECT ... FOR UPDATE`), konversi Quotation → Invoice, cetak/unduh PDF (`pdf-lib`), tautan publik `/p/inv/[token]` & pengingat WhatsApp tagihan jatuh tempo.
- **Invoice Berulang (*Recurring*)**: Jadwal `WEEKLY`, `MONTHLY`, `QUARTERLY`, `YEARLY` dengan *clamp* tanggal akhir bulan dan dukungan endpoint cron (`X-Cron-Secret`).
- **Payment Gateway Adapter**: Mendukung mode `MOCK` (checkout publik `/p/pay/[externalId]` untuk demo/dev), `XENDIT`, dan `MIDTRANS` lengkap dengan webhook verifikasi.
- **e-Meterai Adapter**: Dukungan mode `MOCK` (nomor seri sandbox) dan `PERURI` (API eksternal) dengan cap resmi pada PDF invoice & halaman publik.
- **Multi-Currency**: Input invoice mata uang asing (mis. USD/SGD) dengan konversi kurs otomatis ke IDR pada jurnal akuntansi.

### 3. Kas, Bank, Biaya & Pembelian
- **Kas & Bank**: Multi-rekening (Kas Tunai, Bank, e-Wallet, Settlement Gateway), kas masuk/keluar, dan transfer antar rekening.
- **Rekonsiliasi Bank CSV**: Impor mutasi bank CSV dan pencocokan (*matching*) ke baris jurnal akuntansi.
- **Biaya & Utang Usaha**: Catat biaya langsung (`PAID`) atau tagihan jatuh tempo (`UNPAID`) dengan lampiran foto struk.
- **Smart Receipt OCR**: Ekstraksi nominal, tanggal, dan vendor struk menggunakan **Gemini API** (opsional via `GEMINI_API_KEY`) dengan *fallback* parser teks Bahasa Indonesia deterministik.
- **Pembelian (PO), Persediaan & Surat Jalan**: Purchase Order (`DRAFT` → `SENT` → `RECEIVED`) yang otomatis menambah stok, menghitung **HPP Rata-Rata Tertimbang (*Weighted Average Cost*)**, membentuk satu jurnal akuntansi seimbang tanpa *double posting*, serta **Surat Jalan** PDF tanpa harga dengan 3 kotak tanda tangan.

### 4. Akuntansi Double-Entry, Pajak & 7 Laporan Keuangan
Setiap transaksi keuangan diproses melalui mesin jurnal berimbang (*debit = kredit*) dengan dukungan **Tanggal Tutup Buku (`lockDate`)**, pembatalan berbasis **Jurnal Pembalik (`VOID/REVERSAL`)**, serta **Jurnal Manual**.

Laporan keuangan siap ekspor **CSV** & **PDF**:
1. **Laba Rugi** (*Profit & Loss*)
2. **Arus Kas** (*Cash Flow*)
3. **Aging Piutang & Utang**
4. **Neraca** (*Balance Sheet*)
5. **Neraca Saldo** (*Trial Balance*)
6. **Buku Besar** (*General Ledger*)
7. **Ringkasan Pajak & Ekspor CSV e-Faktur DJP** (format `FK` / `OF`)

### 5. Keamanan, Kolaborasi, Developer API & SaaS Admin
- **RBAC Tim**: `OWNER`, `FINANCE`, `STAFF`, `VIEWER` + **Audit Log** lengkap per bisnis.
- **Open API & Webhooks**: Autentikasi `X-API-Key` (`ksk_live_...`, di-hash SHA-256) dan *outbound webhook* bertanda tangan **HMAC-SHA256**.
- **SaaS Multi-Tenant & Super Admin**: Konsol `/admin` untuk memantau tenant dan mengelola paket (`FREE`, `PRO`, `ENTERPRISE`).
- **PWA Mobile-First**: Navigasi bawah ponsel, tombol cepat `+` FAB, kamera struk, manifest & *service worker* siap install.

---

## Arsitektur & Dokumentasi Desain

- [PRD.md](./PRD.md) — Spesifikasi kebutuhan produk & benchmark
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Arsitektur dual-mode, struktur modul & strategi keamanan
- [docs/DATABASE_ERD.md](./docs/DATABASE_ERD.md) — Skema relasional database & presisi akuntansi
- [docs/MVP_FLOWS_AND_WIREFRAMES.md](./docs/MVP_FLOWS_AND_WIREFRAMES.md) — Alur layar & wireframe UX web/mobile

**Tech Stack Utama:** Next.js 15 (App Router, React 19), TypeScript, Tailwind CSS v4, PostgreSQL, Prisma ORM v6, Zod, `decimal.js`, `jose`, `bcryptjs`, `pdf-lib`, Vitest, Docker Compose.

---

## Instalasi Cepat (*Quick Start*)

### Prasyarat
- **Node.js** `>= 22.x` & **npm**
- **PostgreSQL** `16` atau `18` (lokal), **atau** **Docker Desktop**

### Opsi A — Menggunakan PostgreSQL Lokal

1. Pastikan database `kasku` sudah dibuat di PostgreSQL lokal:
   ```sql
   CREATE DATABASE kasku;
   ```
2. Salin `.env.example` menjadi `.env` (jika belum ada), lalu sesuaikan `DATABASE_URL` dan isi `AUTH_SECRET` acak minimal 32 karakter:
   ```env
   DATABASE_URL="postgresql://postgres:PASSWORD_ANDA@localhost:5432/kasku?schema=public"
   ```
3. Instal dependensi, sinkronisasi skema, seed akun + data demo, dan jalankan server:
   ```bash
   npm install
   npm run db:push
   npm run db:seed
   npm run db:seed:demo
   npm run dev
   ```
4. Buka [http://localhost:3000](http://localhost:3000).

> **Catatan PowerShell 5.1 (Windows):** Gunakan `;` (bukan `&&`) jika menggabungkan perintah dalam satu baris:
> ```powershell
> npm run db:push; npm run db:seed; npm run db:seed:demo; npm run dev
> ```

### Opsi B — Menggunakan Docker Compose

**1. Hanya Database PostgreSQL untuk Development Lokal:**
```bash
docker compose up -d postgres
npm run db:push
npm run db:seed
npm run db:seed:demo
npm run dev
```

**2. Full Production Stack (App + PostgreSQL):**
```bash
docker compose up -d --build
docker compose exec app npx prisma db push
docker compose exec app npm run db:seed
# Opsional — isi data demo transaksi realistis:
docker compose exec app npm run db:seed:demo
```
Aplikasi akan berjalan di `http://localhost:3000` (atau port sesuai `APP_PORT` di `.env`).

---

## Panduan Dual-Mode Deployment & Lisensi

Kasku dapat dijalankan dalam dua mode hanya dengan mengubah *environment variable* tanpa mengubah kode:

### Mode 1: Internal / Jual Lepas *White-Label* (`APP_MODE=single_tenant`)
Cocok untuk penggunaan perusahaan sendiri atau dijual lepas (*self-hosted license*) kepada klien.
```env
APP_MODE=single_tenant
ALLOW_PUBLIC_SIGNUP=false
APP_NAME="Nama Brand Klien"
APP_PRIMARY_COLOR="#0F766E"
```
- Pendaftaran publik dikunci; admin menambahkan anggota melalui **Pengaturan → Tim**.
- Seluruh fitur (`recurring`, `payment gateway`, `API`, `multi-currency`, `e-Meterai`) **terbuka penuh** tanpa batasan paket SaaS.

**Checklist serah-terima paket klien jual lepas:**
- Kirim repository / Docker image + `docker-compose.yml` + `.env.example`
- Pastikan klien mengganti `AUTH_SECRET`, `CRON_SECRET`, `POSTGRES_PASSWORD`, dan akun owner awal (`SEED_OWNER_*`)
- Siapkan jadwal *backup* PostgreSQL (`pg_dump`) dan volume folder `./uploads`

### Mode 2: Public Multi-Tenant SaaS (`APP_MODE=saas`)
Cocok untuk mengoperasikan Kasku sebagai platform berlangganan publik.
```env
APP_MODE=saas
ALLOW_PUBLIC_SIGNUP=true
```
- Pengguna baru dapat mendaftar mandiri di `/register` dan membuat workspace bisnisnya sendiri.
- Pembatasan paket dikelola otomatis oleh `src/shared/constants/plans.ts`:

| Paket | Harga Label | Maks. Invoice / Bln | Maks. Anggota | Recurring & PG | API & Webhook | Multi-Currency & e-Meterai |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `FREE` | Rp 0 / bln | 30 | 2 | — | — | — |
| `PRO` | Rp 149.000 / bln | Tanpa batas | 10 | Aktif | Aktif | — |
| `ENTERPRISE` | Rp 399.000 / bln | Tanpa batas | Tanpa batas | Aktif | Aktif | Aktif |

- Pengguna dengan `isPlatformAdmin = true` (default: akun hasil `db:seed`) dapat mengelola seluruh tenant dan mengubah paket dari halaman **`/admin`**.

---

## Referensi Environment Variables

| Variable | Default | Keterangan |
| :--- | :--- | :--- |
| `APP_MODE` | `single_tenant` | `single_tenant` (internal/jual lepas) atau `saas` (multi-tenant) |
| `ALLOW_PUBLIC_SIGNUP` | `false` (single) / `true` (saas) | Mengizinkan registrasi pengguna baru dari `/register` |
| `APP_NAME` | `Kasku` | Nama brand default aplikasi (*white-label*) |
| `APP_PRIMARY_COLOR` | `#0F766E` | Warna aksen hex default aplikasi |
| `DATABASE_URL` | — | Connection string PostgreSQL |
| `AUTH_SECRET` | *(wajib ≥16 char di prod)* | Secret penandatanganan JWT sesi (`HS256`) |
| `STORAGE_DRIVER` | `local` | Driver penyimpanan lampiran (`local` / `s3`) |
| `LOCAL_UPLOAD_DIR` | `./uploads` | Direktori simpan lampiran lokal |
| `PAYMENT_GATEWAY_PROVIDER` | `mock` | Provider pembayaran: `mock`, `xendit`, atau `midtrans` |
| `XENDIT_SECRET_KEY` | `""` | Secret API key Xendit (jika memakai Xendit) |
| `XENDIT_WEBHOOK_TOKEN` | `""` | Token verifikasi callback webhook Xendit |
| `MIDTRANS_SERVER_KEY` | `""` | Server key Midtrans (jika memakai Midtrans) |
| `MIDTRANS_IS_PRODUCTION` | `false` | Set `true` untuk environment produksi Midtrans |
| `CRON_SECRET` | `""` | Secret otorisasi header `X-Cron-Secret` untuk *recurring invoice* |
| `EMETERAI_PROVIDER` | `mock` | Provider e-Meterai: `mock` atau `peruri` |
| `PERURI_API_URL` | `""` | URL endpoint API Peruri e-Meterai |
| `PERURI_API_KEY` | `""` | API key Bearer untuk Peruri e-Meterai |
| `GEMINI_API_KEY` | `""` | Opsional; jika kosong, OCR struk otomatis memakai parser teks lokal |
| `SEED_OWNER_EMAIL` | `admin@kasku.local` | Email akun owner/platform-admin awal saat seeding |
| `SEED_OWNER_PASSWORD` | `Admin123!` | Password akun owner awal saat seeding |
| `SEED_OWNER_NAME` | `Admin Kasku` | Nama lengkap akun owner awal |
| `APP_PORT` | `3000` | Port aplikasi pada Docker Compose |
| `POSTGRES_USER` | `kasku` | User container PostgreSQL Docker Compose |
| `POSTGRES_PASSWORD` | `kasku_secret` | Password container PostgreSQL Docker Compose |
| `POSTGRES_DB` | `kasku` | Nama database container PostgreSQL Docker Compose |

---

## Integrasi Developer

### 1. Autentikasi API (`/api/v1/*`)
- **Cookie Sesi (Web / PWA):** otomatis dikirim melalui HttpOnly cookie `kasku_session`.
- **Bearer JWT (Mobile / Klien):** kirim header:
  ```http
  Authorization: Bearer <jwt_token>
  X-Business-Id: <uuid_bisnis_aktif>
  ```
- **Open API Key (POS / e-Commerce / ERP):** buat key di **Pengaturan → API & Webhook**, lalu kirim header:
  ```http
  X-API-Key: ksk_live_xxxxxxxxxxxx
  ```

### 2. Verifikasi Outbound Webhook
Setiap webhook dikirim dengan header:
- `X-Kasku-Event`: nama event (mis. `invoice.issued`, `invoice.paid`, dll.)
- `X-Kasku-Signature`: digest hex **HMAC-SHA256** dari raw JSON body menggunakan `secret` (`whsec_...`) endpoint Anda.

### 3. Cron Otomatis Invoice Berulang
Jadwalkan pemanggilan harian (mis. pukul 01:00 WIB) ke:
```bash
curl -X POST http://localhost:3000/api/v1/recurring-invoices/run \
  -H "X-Cron-Secret: <CRON_SECRET_ANDA>"
```

---

## Akun Demo & Data Seeding

Kredensial default setelah menjalankan `npm run db:seed` atau `npm run db:seed:demo`:
- **Email:** `admin@kasku.local` (atau sesuai `SEED_OWNER_EMAIL`)
- **Password:** `Admin123!` (atau sesuai `SEED_OWNER_PASSWORD`)
- **Hak Akses:** `OWNER` pada workspace & `isPlatformAdmin = true` (`/admin`)

Data yang dibuat oleh `npm run db:seed:demo` (*idempotent* — aman dijalankan ulang, dan seluruh transaksi diproses lewat mesin akuntansi *double-entry* asli sehingga Neraca & Neraca Saldo tetap seimbang):
- Profil bisnis **CV Kasku Niaga Sejahtera** (preset `TRADING`, seluruh 6 modul aktif)
- 2 dompet saldo awal: **Kas Operasional** (Rp 15.000.000) & **Bank BCA Bisnis** (Rp 85.000.000)
- 1 Cost Center / Proyek (`PRJ-Q1`), 3 Pelanggan, 2 Supplier (lengkap dengan NPWP & nomor WhatsApp)
- 2 Barang dagang terlacak stok + 2 Layanan jasa
- 1 **Purchase Order** berstatus `RECEIVED` (mengisi stok & HPP rata-rata, dibayar termin 50%)
- 5 **Invoice** berbagai status (`PAID` dengan **e-Meterai**, `PARTIAL`, `OVERDUE`, multi-currency `USD`, `DRAFT`) + 1 **Quotation**
- 1 **Surat Jalan** (`DELIVERED`)
- 2 biaya lunas, 1 utang biaya, 1 transfer kas internal
- 1 jadwal **Recurring Invoice** bulanan & kurs `USD/IDR` (`16.250`) + `SGD/IDR` (`12.100`)

---

## Daftar Skrip NPM

| Skrip | Fungsi |
| :--- | :--- |
| `npm run dev` | Menjalankan server development Next.js |
| `npm run build` | Build produksi Next.js (`output: "standalone"`) |
| `npm run start` | Menjalankan server produksi dari hasil build |
| `npm run lint` | Pemeriksaan lint Next.js |
| `npm test` | Menjalankan seluruh unit test Vitest |
| `npm run db:generate` | Generate Prisma Client |
| `npm run db:push` | Sinkronisasi `prisma/schema.prisma` ke PostgreSQL |
| `npm run db:migrate` | Membuat & menerapkan migrasi Prisma dev |
| `npm run db:seed` | Seeding akun owner awal & workspace default |
| `npm run db:seed:demo` | Seeding dataset demo realistis (idempotent) |
