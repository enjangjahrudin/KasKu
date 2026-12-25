# Product Requirements Document (PRD) — Kasku

| Metadata | Detail |
| :--- | :--- |
| **Nama Produk (Sementara)** | **Kasku** |
| **Versi Dokumen** | 1.0 (Finalized Baseline — Ready for Technical Design & MVP Build) |
| **Tanggal** | 24 Desember 2026 |
| **Status** | Disetujui untuk Fase Perancangan & MVP |
| **Bahasa Utama** | Bahasa Indonesia (arsitektur siap lokalisasi/multi-bahasa) |
| **Dokumen Terkait** | [ARCHITECTURE.md](docs/ARCHITECTURE.md) · [DATABASE_ERD.md](docs/DATABASE_ERD.md) · [MVP_FLOWS_AND_WIREFRAMES.md](docs/MVP_FLOWS_AND_WIREFRAMES.md) |

---

## Keputusan Produk yang Telah Dikonfirmasi

1. **Model Produk & Distribusi:** Tahap awal digunakan untuk **bisnis internal sendiri**, namun dirancang sejak hari pertama agar siap berevolusi menjadi **SaaS multi-tenant** maupun **lisensi jual lepas / *self-hosted* (*white-label*)** melalui sakelar konfigurasi `APP_MODE=single_tenant|saas`.
2. **Strategi Platform Tahap Awal:** **Web Responsive + PWA (*Progressive Web App*)** terlebih dahulu agar dapat diinstal dan digunakan nyaman di Desktop maupun HP. Arsitektur backend dibangun **API-first (`/api/v1/*`)** agar aplikasi **Mobile Native (React Native / Expo)** dapat ditambahkan pada Phase 2 tanpa menulis ulang logika bisnis.
3. **Tech Stack (Opsi A — TypeScript Fullstack):**
   - **Web & API:** Next.js (App Router, TypeScript), Tailwind CSS, shadcn/ui
   - **Database & ORM:** PostgreSQL + Prisma ORM
   - **Validasi & Keamanan:** Zod, Auth.js (atau JWT/Session + RBAC)
   - **PDF, Visualisasi & PWA:** `@react-pdf/renderer`, Recharts, Web App Manifest + Service Worker
   - **Ekspansi Mobile (Phase 2):** React Native (Expo) dengan *shared types*, skema Zod, dan API client

---

## 1. Ringkasan Eksekutif & Visi Produk

**Visi:** Menjadi platform operasional keuangan terpadu (Web & Mobile PWA) yang memudahkan berbagai jenis usaha mengelola **invoice digital, kas & bank, biaya operasional, utang-piutang, hingga laporan keuangan otomatis** tanpa mewajibkan pengguna memahami akuntansi teknis.

### Prinsip Desain Utama
1. ***Invisible Accounting*:** Pengguna cukup membuat invoice, menerima pembayaran, dan mencatat kas/biaya. Sistem secara otomatis membentuk jurnal berpasangan (*double-entry ledger*) yang seimbang di belakang layar.
2. ***Adaptive by Business Type*:** Tampilan, daftar akun (*Chart of Accounts*), istilah UI, dan modul aktif otomatis menyesuaikan jenis usaha agar usaha kecil tidak terbebani fitur kompleks, sementara usaha B2B/menengah tetap memiliki kedalaman fitur yang dibutuhkan.
3. ***Mobile for Action, Web for Control*:** Pengalaman mobile PWA dioptimalkan untuk pencatatan cepat di lapangan, foto struk kamera, kirim tagihan ke WhatsApp, dan pemantauan kas. Pengalaman desktop dioptimalkan untuk pembuatan invoice massal/detail, rekonsiliasi, pengaturan, dan analisis laporan.
4. ***Dual-Ready Architecture*:** Satu basis kode melayani tiga skenario bisnis tanpa *rewrite*: pemakaian internal, penjualan lisensi *self-hosted/white-label*, dan langganan SaaS publik.

---

## 2. Referensi & Positioning Pasar

### 2.1 Benchmark Produk Indonesia
| Referensi | Fokus Utama | Keunggulan untuk Diadopsi | Keterbatasan yang Ditutup Kasku |
| :--- | :--- | :--- | :--- |
| **Paper.id** *(Referensi Utama)* | Invoice digital & pembayaran B2B | Pembuatan invoice cepat, *payment link* (QRIS, VA, e-wallet, kartu kredit), kirim WA/Email, *auto-reminder*, rekonsiliasi otomatis, e-Meterai Peruri. | Modul akuntansi mendalam & pelacakan per proyek/stok terbatas. |
| **BukuWarung** | Kas harian usaha mikro (mobile-first) | Sangat simpel untuk non-akuntan; catat kas masuk/keluar & utang-piutang dalam hitungan detik di HP. | Tidak mendukung laporan keuangan standar (Neraca/Buku Besar) atau skenario B2B/pajak formal. |
| **Kledo** | Akuntansi cloud UMKM | UI bersih, ramah pemula, laporan lengkap (Laba Rugi, Neraca, Arus Kas), inventori menengah. | Pengalaman *public billing link* & pembayaran instan tidak sepraktis Paper.id. |
| **Mekari Jurnal** | Akuntansi & ekosistem bisnis | Multi-cabang/gudang, laporan komprehensif, integrasi HR & pajak, analitik. | Biaya tinggi & kurva belajar lebih berat untuk usaha kecil. |
| **Accurate Online** | Akuntansi mendalam, stok, manufaktur | Kuat di HPP, multi-gudang, pajak lokal (e-Faktur/e-Bupot), dan *audit trail*. | Terlalu kompleks untuk usaha jasa, freelancer, atau UMKM tahap awal. |

### 2.2 Benchmark Produk Global
- **Xero:** Standar emas untuk *cash flow dashboard*, rekonsiliasi bank, multi-currency, dan kolaborasi tim/akuntan.
- **Zoho Books:** Kuat pada *end-to-end workflow* (`Quotation` → `Sales Order` → `Invoice` → `Payment`), *client portal*, dan otomasi pengingat.
- **FreshBooks:** Pengalaman terbaik untuk bisnis jasa/proyek (retainer, termin, *milestone billing*, tampilan invoice profesional).
- **Wave:** Referensi model *freemium* untuk pencatatan kas & invoice simpel yang dimonetisasi lewat biaya transaksi pembayaran.

### 2.3 Referensi Open-Source (Pola Arsitektur)
- **Invoice Ninja:** Arsitektur **API-first** (satu REST API melayani Web + Mobile/Desktop) dan pemrosesan asinkron untuk PDF, *recurring invoice*, serta notifikasi.
- **Akaunting:** **Modular Monolith** dengan *double-entry accounting* sebagai inti dan fitur tambahan berbasis modul/toggle.
- **Crater:** Desain simpel yang fokus pada *invoice, estimate, expense,* dan pajak untuk Web & Mobile.
- **Frappe Books:** Struktur *Chart of Accounts* dan *double-entry ledger* yang rapi namun ramah pengguna awam.

### 2.4 Positioning Kasku
Menggabungkan **kesederhanaan kas harian ala BukuWarung** + **kecepatan invoice & *public payment link* ala Paper.id** + **kerapian laporan *double-entry* ala Kledo/Xero**, dengan pembeda utama **preset adaptif per jenis usaha** dan **kesiapan *dual deployment*** (internal / jual lepas / SaaS).

---

## 3. Profil Jenis Usaha & Onboarding Preset

Saat pengguna membuat workspace bisnis baru, sistem menyediakan **Onboarding Business Preset** (`business_type`) yang otomatis men-seed *Chart of Accounts (CoA)*, template invoice default, termin pembayaran, istilah antarmuka, dan modul aktif (`enabled_modules_json`).

| Kode Preset | Jenis Usaha | Fokus Kebutuhan Utama | Modul Aktif Bawaan |
| :--- | :--- | :--- | :--- |
| `SERVICE` | Jasa / Agensi / Konsultan / Freelancer | Penawaran (*Quotation*), termin/DP, tagihan berulang (*retainer*), PPh 23, pelacakan per proyek. | Invoice, Quotation, Recurring *(P2)*, Kas & Bank, Biaya, Proyek/Cost Center, Laporan. |
| `TRADING` | Dagang / Retail / Grosir / Distributor | Katalog barang, stok & HPP, Surat Jalan, PO, utang-piutang supplier & buyer. | Invoice, PO *(P2)*, Surat Jalan *(P2)*, Inventori/Stok, Kas & Bank, Utang-Piutang, Laporan. |
| `FNB` | F&B / Kafe / Katering | Rekap pemasukan harian cepat, belanja bahan baku, biaya operasional, invoice event/katering. | Kas Harian Cepat, Biaya/Struk, Invoice Katering, Produk/Menu, Laporan. |
| `PROJECT` | Kontraktor / EO / Proyek | Tagihan progres (termin 1, 2, pelunasan), alokasi biaya per proyek, anggaran vs realisasi. | Invoice Termin, Biaya per Proyek (*Cost Center*), PO *(P2)*, Kas & Bank, Laba Rugi per Proyek. |
| `MICRO` | Usaha Mikro / Mode Simpel | Catat uang masuk/keluar cepat, buku utang-piutang, kirim tagihan via WhatsApp. | Kas Masuk/Keluar, Utang-Piutang, Invoice Simpel, Ringkasan Laba Rugi. |

---

## 4. Ruang Lingkup Fitur (*Functional Requirements*)

### 4.1 Multi-Usaha, Multi-Cabang & Manajemen Akses (RBAC)
- **Multi-Business Workspace:** Satu akun pengguna dapat memiliki/tergabung di lebih dari satu entitas usaha (pembukuan, nomor dokumen, pajak, dan kontak terisolasi penuh per `business_id`).
- **Role-Based Access Control (RBAC):**
  - `OWNER` (*Super Admin*): Akses penuh termasuk pengaturan bisnis, branding, anggota tim, tutup buku (*lock period*), dan void transaksi.
  - `FINANCE` (*Admin Keuangan*): Kelola invoice, pembayaran, kas & bank, biaya, rekonsiliasi, dan laporan keuangan.
  - `STAFF` (*Sales / Kasir / Operasional*): Buat penawaran/invoice atau catat kas masuk/biaya operasional (tanpa akses laba rugi keseluruhan, tutup buku, atau pengaturan tim).
  - `VIEWER` (*Akuntan / Auditor*): Akses *read-only* laporan keuangan, buku besar, jurnal, dan ekspor data.
- **Konfigurasi Bisnis:** Profil usaha, logo, warna merek, tanda tangan & stempel digital, info rekening bank di invoice, format penomoran dokumen, dan tanggal tutup buku (`lock_date`).

### 4.2 Modul Invoice & Penagihan Digital (*Accounts Receivable*)
- **Alur Dokumen Fleksibel:** `Penawaran (Quotation)` → `Sales Order` *(P2)* → `Surat Jalan` *(P2)* → `Invoice Penjualan` → `Kuitansi Pembayaran (Receipt)`.
- **Pembuatan Invoice Cepat:**
  - Penomoran otomatis yang dapat dikustomisasi (mis. `INV/{YYYY}/{MM}/{0001}`) tanpa celah/duplikasi.
  - Kustomisasi tampilan profesional (logo, warna aksen, stempel, tanda tangan digital, catatan rekening, syarat & ketentuan).
  - Diskon (persen/nominal per item maupun subtotal) dan multi-pajak fleksibel: pajak penambahan (`ADDITIVE`, mis. PPN 11%/12%, PB1) dan pajak pemotongan (`WITHHOLDING`, mis. PPh 23).
  - Dukungan **DP / Pembayaran Bertahap (*Partial Payment*)** dan perhitungan sisa tagihan otomatis (`balance_due`).
- **Distribusi & Penagihan:**
  - **Public Invoice Link (`/p/inv/[token]`):** Halaman tagihan web bersih yang dapat dibuka klien tanpa login, lengkap dengan tombol unduh PDF dan instruksi/status pembayaran.
  - **Berbagi Instan via WhatsApp & Email:** Template pesan terformat otomatis dengan tautan invoice/PDF (Web Share API / *deep link* `wa.me` di MVP; WhatsApp API otomatis di Phase 2).
  - **Recurring Invoice *(Phase 2)*:** Jadwal otomatis mingguan/bulanan/tahunan.
  - **Payment Reminder *(Phase 2)*:** Pengingat otomatis sebelum/saat/setelah jatuh tempo (H-3, H0, H+3, H+7).
- **Pembayaran Digital *(Phase 2)*:**
  - Adapter *Payment Gateway* Indonesia (Xendit / Midtrans) untuk QRIS, Virtual Account, E-Wallet, dan Kartu Kredit.
  - *Auto-reconciliation* melalui webhook idempoten (`Unpaid` → `Partial` → `Paid`, saldo settlement bertambah, jurnal otomatis terbentuk).
- **e-Meterai *(Phase 3)*:** Integrasi pembubuhan e-Meterai resmi Peruri langsung dari aplikasi.

### 4.3 Modul Pembelian & Pengeluaran (*Accounts Payable & Expense*)
- **Pengeluaran Operasional (MVP):** Pencatatan biaya cepat (kategori beban, vendor opsional, nominal, pajak, tanggal, *cost center*/proyek, status **Sudah Dibayar** atau **Belum Dibayar / Utang Usaha**, serta unggah foto struk/nota dari galeri atau kamera HP).
- **Pelunasan Utang Biaya (MVP):** Pencatatan pembayaran penuh atau bertahap atas biaya/tagihan supplier yang berstatus belum lunas.
- **Purchase Order & Tagihan Pembelian Lengkap *(Phase 2)*:** PO ke supplier, konversi ke *Purchase Invoice*, serta pelacakan penerimaan barang.
- **Approval Workflow *(Phase 2)*:** Pengajuan pengeluaran oleh staf yang memerlukan persetujuan `OWNER`/`FINANCE` di atas ambang batas nominal tertentu.

### 4.4 Modul Kas & Bank (*Cashbook & Treasury*)
- **Multi-Akun Kas & Rekening:** Kas Tunai, beberapa rekening bank, *Petty Cash*, E-Wallet, dan akun *Settlement Payment Gateway*.
- **Transaksi Cepat:** Kas Masuk (`CASH_IN`), Kas Keluar (`CASH_OUT`), dan **Transfer Antar Akun (`TRANSFER`)** yang tidak dihitung sebagai pendapatan maupun biaya.
- **Buku Utang & Piutang:** Daftar invoice penjualan & tagihan biaya belum lunas lengkap dengan **Aging Report** (Belum jatuh tempo, 1–30, 31–60, 61–90, >90 hari).
- **Rekonsiliasi Bank *(Phase 2)*:** Impor mutasi bank CSV/Excel dengan pencocokan semi-otomatis.

### 4.5 Modul Produk, Jasa & Inventori Modular
- Katalog item bertipe **Jasa (`SERVICE`)** (tanpa pelacakan stok) atau **Barang (`GOODS`)** (SKU, satuan, harga beli, harga jual, akun pendapatan & akun biaya/HPP).
- Pelacakan stok modular (opsional per produk): penyesuaian stok otomatis saat transaksi dikonfirmasi *(full weighted-average/FIFO HPP & peringatan stok minimum pada Phase 2)*.

### 4.6 Modul Akuntansi Otomatis & Laporan Keuangan
- **Mesin Jurnal Otomatis (*Double-Entry Ledger*):** Setiap dokumen/transaksi yang dikonfirmasi otomatis menghasilkan entri jurnal seimbang (`Total Debit == Total Kredit`).
- **Tutup Buku & Koreksi Aman:** Tidak ada penghapusan fisik (*hard delete*) atas transaksi yang sudah terposting. Koreksi dilakukan melalui **Void / Reversal Entry**, dan periode sebelum `lock_date` dikunci dari perubahan.
- **Jurnal Manual *(Phase 2)*:** Untuk penyesuaian akuntan (penyusutan aset, akrual, koreksi saldo).
- **Daftar Laporan Real-Time (Filter Periode, *Cost Center*, Ekspor PDF & CSV/Excel):**
  1. **Dashboard Eksekutif (MVP):** Total saldo kas, grafik arus kas masuk vs keluar, omzet vs biaya, peringatan piutang & utang jatuh tempo, serta aktivitas terbaru.
  2. **Laporan Laba Rugi (*Profit & Loss*, MVP):** Pendapatan, HPP, Laba Kotor, Biaya Operasional, Laba Bersih (beserta opsi perbandingan periode).
  3. **Laporan Arus Kas (*Cash Flow*, MVP):** Pergerakan kas masuk/keluar per kategori (operasional, investasi, pendanaan) dan rekonsiliasi saldo awal–akhir.
  4. **Aging Piutang & Utang (MVP):** Ringkasan umur tagihan pelanggan dan kewajiban supplier.
  5. **Neraca (*Balance Sheet*, Phase 2):** Aset, Kewajiban, dan Ekuitas.
  6. **Buku Besar (*General Ledger*) & Neraca Saldo (*Trial Balance*, Phase 2).**
  7. **Rekap Pajak & Laporan Operasional *(Phase 2)*:** Penjualan per pelanggan/produk, pengeluaran per kategori, PPN Keluaran/Masukan, dan PPh.

---

## 5. Strategi Web Responsive + PWA (dan Kesiapan Mobile Native)

| Aspek | Desktop Web (MVP) | Mobile PWA (MVP) | Mobile Native Expo (Phase 2) |
| :--- | :--- | :--- | :--- |
| **Peran Utama** | Pusat kendali, input detail, manajemen data, analisis laporan & ekspor. | Transaksi lapangan cepat, foto struk, kirim WA, cek saldo & jatuh tempo. | Notifikasi *push* native, biometrik, *offline sync* penuh. |
| **Navigasi & UI** | Sidebar tetap kiri + top bar switcher bisnis + tabel filter lengkap. | Bottom navigation (5 tab) + tombol aksi cepat (`+` FAB) di tengah. | Menggunakan desain & alur yang sama dari PWA. |
| **Fitur Perangkat** | Cetak/unduh PDF, *keyboard shortcut*, drag-and-drop lampiran. | *Install to Home Screen*, kamera langsung (`capture="environment"`), Web Share API, `wa.me` deep link, *cache shell* offline. | Push notification (FCM/APNs), native share sheet, SQLite offline queue. |
| **Berbagi Kode** | Next.js App Router + Tailwind + shadcn/ui. | Basis kode Web yang sama (100% responsif). | Berbagi *types*, skema validasi Zod, & API client `/api/v1/*`. |

---

## 6. Kebutuhan Non-Fungsional (NFR)

1. **Integritas & Presisi Keuangan:**
   - Seluruh nilai moneter wajib disimpan sebagai `DECIMAL(18,2)` (PostgreSQL) dan diproses dengan aritmetika desimal (mis. `Decimal.js` / integer *minor unit* di runtime). **Dilarang menggunakan *floating point* (`number` biasa) untuk kalkulasi uang.**
   - Tarif pajak disimpan sebagai `DECIMAL(5,2)`.
   - Prinsip ***immutable accounting***: transaksi berstatus `POSTED` tidak boleh dihapus atau diubah nominalnya secara diam-diam; perubahan dilakukan via **Void / Jurnal Pembalik**.
   - Penomoran dokumen berurutan (*gap-free*) menggunakan transaksi DB + *row locking*.
2. **Keamanan & Isolasi Data:**
   - Wajib menyertakan *scoping* `business_id` pada setiap kueri database dan pengecekan otorisasi RBAC di lapisan server.
   - Autentikasi berbasis session/JWT aman (`HttpOnly`, `Secure`, `SameSite`), password di-hash (Argon2/bcrypt), proteksi CSRF & *rate limiting* pada endpoint publik (`/p/inv/[token]`, login).
   - ***Audit Trail* Imutabel:** Setiap pembuatan, pengeditan, posting, void, perubahan pengaturan, dan login penting dicatat di `audit_logs` beserta pengguna, waktu, IP, serta *snapshot* data sebelum dan sesudah.
   - Komunikasi wajib HTTPS/TLS; unggahan lampiran dibatasi tipe MIME dan ukuran serta disimpan di luar direktori eksekusi.
3. **Performa & Keandalan:**
   - Respons API standar `< 300 ms` (p95) untuk operasi transaksi harian dan `< 2 detik` untuk generasi laporan periode 1 tahun.
   - Operasi berat atau eksternal (generasi PDF besar, email/WA massal, webhook pembayaran) bersifat idempoten dan siap dipindahkan ke antrean background worker.
   - Target ketersediaan (*availability*) ≥ 99,5% untuk mode cloud/SaaS, disertai strategi backup PostgreSQL harian otomatis.
4. **Kesiapan Lokalisasi & Kepatuhan:**
   - Format mata uang default `IDR` (dengan struktur kolom `currency` siap multi-currency di Phase 3), format tanggal Indonesia, dan zona waktu default `Asia/Jakarta` (configurable per bisnis).

---

## 7. Model Deployment & Monetisasi (Single-Tenant vs SaaS)

| Aspek | Mode Internal / Jual Lepas (`APP_MODE=single_tenant`) | Mode SaaS Publik (`APP_MODE=saas`) |
| :--- | :--- | :--- |
| **Target** | Pemakaian bisnis sendiri atau dijual putus/lisensi ke klien (*self-hosted / white-label*). | Platform cloud berlangganan untuk banyak UMKM/perusahaan. |
| **Registrasi Publik** | Dimatikan secara default (hanya *Owner* pertama yang di-seed / undangan admin). | Terbuka dengan verifikasi email/OTP & onboarding mandiri. |
| **Branding / White-Label** | Nama aplikasi, logo, favicon, dan warna primer dikonfigurasi lewat ENV / pengaturan bisnis. | Branding platform Kasku + logo masing-masing tenant pada dokumen invoice. |
| **Infrastruktur Minimum** | 1 container Next.js + 1 PostgreSQL + penyimpanan lokal (`/uploads`) via Docker Compose (hemat biaya, mudah dikirim ke klien). | Next.js (multi-instance) + PostgreSQL managed + Object Storage (S3/R2) + Redis/BullMQ opsional. |
| **Monetisasi Masa Depan** | Biaya lisensi satu kali (*one-time license*), *setup*, & paket *maintenance*. | *Freemium* + paket langganan bulanan/tahunan + biaya per transaksi *payment gateway* / e-Meterai. |

---

## 8. Roadmap Pengembangan Bertahap

### Phase 1 — MVP (Fondasi Inti, Web Responsive + PWA)
- Autentikasi, *single/saas toggle*, multi-business workspace, RBAC dasar, dan **Onboarding Preset Jenis Usaha**.
- Master Data: **Kontak** (Pelanggan/Supplier), **Produk/Jasa**, **Akun Kas & Bank**, **Tarif Pajak**, dan **Cost Center/Proyek** sederhana.
- Modul **Kas & Bank**: Kas Masuk, Kas Keluar, Transfer Antar Akun, riwayat mutasi.
- Modul **Invoice Penjualan & Penawaran (Quotation)**: Buat, penomoran otomatis, kustomisasi logo/warna/rekening, multi-pajak, PDF (`@react-pdf/renderer`), **Public Link (`/p/inv/[token]`)**, berbagi via WhatsApp, serta **Partial/Full Payment**.
- Modul **Biaya Operasional**: Catat biaya (lunas / utang usaha), lampiran foto struk kamera, pelunasan utang biaya.
- **Mesin *Double-Entry* Otomatis**: Seeding CoA per preset, posting otomatis, dan fitur **Void / Reversal**.
- **Laporan Inti:** Dashboard Ringkasan, Laba Rugi, Arus Kas, dan Aging Piutang/Utang (+ ekspor PDF & CSV).
- **PWA:** Manifest, Service Worker (*shell caching*), tombol instalasi, navigasi bottom bar & FAB mobile.
- **Packaging:** `docker-compose.yml` siap jalan untuk pemakaian internal maupun serah terima *self-hosted*.

### Phase 2 — Otomasi Pembayaran, Inventori & Mobile Native
- Integrasi **Payment Gateway** (Xendit / Midtrans: QRIS, VA, E-Wallet, Kartu Kredit) + auto-reconcile webhook.
- **Recurring Invoice** & **Automated Payment Reminder** (Email / WhatsApp API).
- **Purchase Order (PO), Surat Jalan, Retur**, serta pelacakan **Stok & HPP (*Weighted Average / FIFO*)**.
- Laporan Lengkap: **Neraca, Buku Besar, Neraca Saldo, Jurnal Manual, Tutup Buku (`lock_date`)**.
- **Approval Workflow** pengeluaran & RBAC penuh.
- **Aplikasi Mobile Native (React Native / Expo)** menggunakan REST API `/api/v1/*` yang sama + push notification & antrean offline.
- Rekonsiliasi mutasi bank (impor CSV/Excel).

### Phase 3 — Skala SaaS & Ekosistem Lanjutan
- Integrasi **e-Meterai resmi Peruri**.
- **AI OCR Scan Struk** (foto nota otomatis menjadi draf biaya).
- **Multi-Cabang, Multi-Gudang, & Multi-Currency** penuh.
- **Modul SaaS Billing:** Manajemen paket langganan, batasan kuota, penagihan otomatis tenant, & dashboard super-admin.
- Ekspor format perpajakan lokal (e-Faktur / rekap SPT) & **Open API / Webhook** untuk integrasi POS / e-Commerce.

---

## 9. Metrik Keberhasilan (KPI)

| Kategori | KPI | Target MVP |
| :--- | :--- | :--- |
| **Aktivasi** | *Time to First Invoice* (waktu daftar → preset → kirim invoice pertama) | **< 3 menit** |
| **Efisiensi Penagihan** | Penurunan rata-rata keterlambatan bayar (*DSO*) dibanding pencatatan manual | **≥ 20%** dalam 3 bulan |
| **Integritas Keuangan** | Persentase transaksi terposting dengan jurnal *balanced* (`Debit == Kredit`) | **100%** (zero anomaly) |
| **Adopsi Mobile/PWA** | Persentase pencatatan biaya/kas harian yang dilakukan dari perangkat mobile | **≥ 50%** transaksi harian |
| **Retensi** | Pengguna aktif mingguan (WAU) mencatat kas atau invoice minimal 3x/minggu | **≥ 70%** (internal/early users) |
| **Portabilitas** | Waktu *deploy* instance `single_tenant` baru lewat Docker Compose | **< 10 menit** |
