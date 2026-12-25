# Alur Pengguna (MVP Flows) & Wireframe Responsif — Kasku

Dokumen ini memetakan alur inti **Phase 1 (MVP)**, sketsa antarmuka (**Desktop Web** dan **Mobile PWA**), inventaris layar, serta kontrak awal endpoint **`/api/v1/*`** agar proses *scaffolding* dan implementasi dapat langsung dimulai.

---

## 1. Alur Pengguna Inti (*Core User Flows*)

### 1.1 Onboarding & Preset Bisnis (Target: < 3 Menit ke Invoice Pertama)

```mermaid
flowchart LR
    A["Buka Aplikasi / Login"] --> B{"Sudah Punya Bisnis?"}
    B -- "Ya" --> D["Dashboard Bisnis Aktif"]
    B -- "Belum" --> C1["Step 1: Nama Usaha & Kontak"]
    C1 --> C2["Step 2: Pilih Jenis Usaha (SERVICE / TRADING / FNB / PROJECT / MICRO)"]
    C2 --> C3["Step 3: Akun Kas/Bank Pertama & Saldo Awal"]
    C3 --> C4["Step 4: Upload Logo & Info Rekening (Opsional)"]
    C4 --> S["Auto-Seed CoA, Nomor Dokumen & Pajak Default"]
    S --> D
```

### 1.2 Siklus Invoice Penjualan → Share WhatsApp → Pembayaran Otomatis

```mermaid
sequenceDiagram
    actor U as Pemilik / Finance
    participant App as Kasku Web / PWA
    participant API as REST API + Double-Entry Engine
    participant DB as PostgreSQL
    actor C as Klien (WhatsApp / Browser)

    U->>App: Buat Invoice (Item, Pajak, Jatuh Tempo)
    App->>API: POST /api/v1/invoices (status: DRAFT)
    API->>DB: Simpan Header + Item + Nomor Otomatis
    DB-->>App: Invoice DRAFT tersimpan

    U->>App: Klik "Terbitkan & Kirim"
    App->>API: POST /api/v1/invoices/:id/issue
    API->>DB: Update SENT + Post Jurnal (Dr Piutang / Cr Pendapatan + PPN)
    DB-->>App: Invoice SENT + public_token siap

    App-->>U: Modal Share (Salin Link / Unduh PDF / Kirim WhatsApp)
    U->>C: Kirim pesan wa.me dengan link /p/inv/token
    C->>App: Buka /p/inv/token (tanpa login)
    App-->>C: Tampilan tagihan + rekening + status + unduh PDF

    C-->>U: Transfer DP atau Pelunasan
    U->>App: Klik "Catat Pembayaran" (Nominal, Akun Bank, PPh opsional)
    App->>API: POST /api/v1/payments
    API->>DB: Simpan Payment + Alokasi + Update PARTIAL/PAID + Post Jurnal (Dr Kas / Cr Piutang)
    DB-->>App: Kuitansi siap & Laporan terbarui real-time
```

### 1.3 Pencatatan Kas & Biaya Cepat (Mobile PWA 1-Tap)

```mermaid
flowchart LR
    A["Tap Tombol + (FAB) di Mobile"] --> B{"Pilih Aksi Cepat"}
    B --> C["Kas Masuk"]
    B --> D["Catat Biaya / Struk"]
    B --> E["Transfer Antar Akun"]
    B --> F["Buat Invoice"]
    D --> D1["Foto Struk Kamera + Isi Nominal & Kategori"]
    D1 --> D2{"Status Bayar?"}
    D2 -- "Lunas" --> D3["Post Jurnal: Dr Beban / Cr Kas-Bank"]
    D2 -- "Belum Bayar (Utang)" --> D4["Post Jurnal: Dr Beban / Cr Utang Usaha"]
    C --> C1["Post Jurnal: Dr Kas-Bank / Cr Akun Lawan"]
    E --> E1["Post Jurnal: Dr Akun Tujuan / Cr Akun Asal"]
    D3 --> G["Dashboard, Kas & Laba Rugi Terbarui"]
    D4 --> G
    C1 --> G
    E1 --> G
```

### 1.4 Alur Pembatalan / Koreksi Aman (*Void & Reversal*)

```mermaid
flowchart LR
    A["User Klik Void pada Dokumen POSTED"] --> B{"Periode <= lock_date?"}
    B -- "Ya" --> X1["Tolak: PERIOD_LOCKED"]
    B -- "Tidak" --> C{"Ada Pembayaran Aktif?"}
    C -- "Ya" --> X2["Minta Void Pembayaran Dahulu"]
    C -- "Tidak" --> D["Isi Alasan Pembatalan"]
    D --> E["Atomik: Status VOID + Jurnal Pembalik (Debit/Kredit Dibalik) + Audit Log"]
```

---

## 2. Wireframe Responsif (Desktop Web & Mobile PWA)

### 2.1 Kerangka Navigasi (*App Shell*)

**Desktop Web (Sidebar Kiri Tetap + Top Bar):**
```text
+------------------+--------------------------------------------------------+
| [Logo] Kasku     | [Switcher: Toko Maju v]    [+ Transaksi Cepat] [User]  |
+------------------+--------------------------------------------------------+
| Dashboard        |                                                        |
| Invoice & Tagih  |                                                        |
| Kas & Bank       |                 KONTEN HALAMAN UTAMA                   |
| Biaya & Utang    |                                                        |
| Kontak           |                                                        |
| Produk / Jasa    |                                                        |
| Laporan          |                                                        |
| ---------------- |                                                        |
| Pengaturan       |                                                        |
+------------------+--------------------------------------------------------+
```

**Mobile PWA (Header Ringkas + Bottom Navigation + Center `+` FAB):**
```text
+-----------------------------------+
| [Toko Maju v]     [Cari] [Profil] |
+-----------------------------------+
|                                   |
|        KONTEN UTAMA MOBILE        |
|    (Kartu Vertikal & Tap-Ready)   |
|                                   |
+-----------------------------------+
| Beranda | Invoice | (+) | Kas | Laporan |
+-----------------------------------+
```
> **Catatan Aksi Tombol `(+)` FAB:** Membuka *bottom sheet* berisi 4 pintasan: **Buat Invoice**, **Catat Biaya (Kamera Struk)**, **Kas Masuk**, dan **Transfer Rekening**.

---

### 2.2 Dashboard Ringkasan (`/dashboard`)

**Desktop:**
```text
+--------------------------------------------------------------------------+
| Ringkasan Keuangan                         [Bulan Ini v] [+ Buat Invoice]|
+--------------------------------------------------------------------------+
| [Total Saldo Kas]    [Piutang Belum Lunas]  [Utang Belum Lunas] [Laba]   |
| Rp 84.500.000        Rp 27.300.000          Rp 6.200.000        Rp 18,4jt|
| 3 rekening aktif     2 jatuh tempo!         1 jatuh tempo minggu ini     |
+--------------------------------------------------------------------------+
| Grafik Arus Kas (6 Bulan Terakhir)      | Perlu Tindakan                 |
|   |   ##        ##                      | • INV/2026/12/0014 Lewat 5 hr  |
|   |   ##  ~~    ##  ~~   [Masuk]        |   PT Nusantara — Rp 12.500.000 |
|   |   ##  ~~    ##  ~~   [Keluar]       |   [Kirim Reminder WA]          |
|   +-----------------------              | • Listrik Kantor — Tempo 2 hr  |
+--------------------------------------------------------------------------+
| Transaksi Terbaru                                        [Lihat Semua ->]|
| 24 Des | Pelunasan INV/2026/12/0012 (BCA)           | +Rp 8.000.000      |
| 23 Des | Beli Bahan Baku (Kas Tunai)                | -Rp 1.450.000      |
| 22 Des | Transfer Kas Tunai -> BCA                  |  Rp 5.000.000      |
+--------------------------------------------------------------------------+
```

**Mobile PWA:**
- Baris atas: Kartu **Total Saldo Kas** (dapat digeser ke samping untuk melihat saldo per rekening).
- Grid 2 kolom: **Piutang** & **Utang** (badge merah jika ada yang lewat jatuh tempo).
- Tombol cepat: `[+ Invoice]` `[+ Biaya]` `[+ Kas]`.
- Daftar **Perlu Tindakan** dan **Transaksi Terbaru** bergaya kartu ringkas.

---

### 2.3 Pembuat Invoice (`/invoices/new`)

**Desktop (*Split-Screen*: Form Kiri + *Live Preview* Kanan):**
```text
+-----------------------------------+--------------------------------------+
| <- Kembali   Buat Invoice Baru    | PRATINJAU DOKUMEN                    |
|-----------------------------------| +----------------------------------+ |
| Pelanggan : [PT Nusantara   v][+] | | [LOGO]                 INVOICE   | |
| No. Inv   : [INV/2026/12/0015   ] | | Toko Maju          #INV/.../0015 | |
| Terbit    : [24 Des 2026]         | | Kepada: PT Nusantara             | |
| Tempo     : [07 Jan 2027] (14 hr) | | -------------------------------- | |
| Proyek    : [Opsional       v]    | | Item          Qty   Harga  Total | |
|                                   | | Jasa Desain    1    5jt    5jt   | |
| DAFTAR ITEM                       | | -------------------------------- | |
| [Jasa Desain] [1] [5.000.000] [x] | | Subtotal          Rp 5.000.000   | |
| [+ Tambah Baris Item]             | | PPN 11%           Rp   550.000   | |
|                                   | | TOTAL             Rp 5.550.000   | |
| Diskon: [0]  PPN: [11% v]         | | Info Rekening: BCA 1234567890    | |
| Catatan / Syarat Pembayaran       | +----------------------------------+ |
| [Simpan Draf] [Terbitkan & Kirim] |                                      |
+-----------------------------------+--------------------------------------+
```

**Mobile PWA (Wizard Berurutan + Sticky Bar Bawah):**
- Step/Section 1: Pelanggan & Tanggal
- Step/Section 2: Tambah Item (tombol besar pilih dari katalog atau ketik manual)
- Step/Section 3: Diskon, Pajak & Catatan + Tombol *toggle* `Lihat Pratinjau`
- Footer lengket: Total Tagihan + `[Simpan]` `[Terbitkan & Kirim WA]`

---

### 2.4 Halaman Invoice Publik (`/p/inv/[token]`) — Inspirasi Paper.id

Halaman yang dilihat pelanggan saat membuka tautan dari WhatsApp atau Email (tanpa login):
```text
+--------------------------------------------------+
|              [LOGO]  Toko Maju                   |
|        Jl. Contoh No. 12 · 0812-xxxx-xxxx        |
+--------------------------------------------------+
| Status: [ BELUM LUNAS ]   Jatuh Tempo: 07 Jan 27 |
| Invoice #INV/2026/12/0015                        |
| Kepada: PT Nusantara                             |
|--------------------------------------------------|
| Rincian Tagihan                                  |
| • Jasa Desain (1 x Rp 5.000.000)   Rp 5.000.000  |
| Subtotal                           Rp 5.000.000  |
| PPN 11%                            Rp   550.000  |
| Total Tagihan                      Rp 5.550.000  |
| Sudah Dibayar                      Rp         0  |
| SISA TAGIHAN                       Rp 5.550.000  |
|--------------------------------------------------|
| Instruksi Pembayaran                             |
| BCA — 1234 5678 90 a.n. Toko Maju  [Salin No.]   |
| (Phase 2: Tombol "Bayar Online — QRIS / VA / CC") |
|--------------------------------------------------|
| [ Unduh PDF Invoice ]    [ Konfirmasi via WA ]   |
+--------------------------------------------------+
```

---

### 2.5 Kas & Bank serta Modal Transaksi Cepat (`/cashbook`)

```text
+--------------------------------------------------------------------------+
| Kas & Bank                         [+ Kas Masuk] [+ Kas Keluar] [Transfer]|
+--------------------------------------------------------------------------+
| [Kas Tunai]           [BCA Operasional]       [OVO / E-Wallet]  [+ Akun] |
| Rp 4.500.000          Rp 78.200.000           Rp 1.800.000               |
+--------------------------------------------------------------------------+
| Filter: [Semua Akun v] [Semua Tipe v] [Desember 2026 v] [Cari...]        |
|--------------------------------------------------------------------------|
| Tanggal | No. Tx      | Keterangan             | Akun  | Masuk   | Keluar|
| 24 Des  | PAY/.../008 | Bayar INV/.../0012     | BCA   | 8,0 jt  | -     |
| 23 Des  | CSH/.../015 | Transfer ke BCA        | Tunai | -       | 5,0 jt|
| 23 Des  | EXP/.../021 | Bahan Baku             | Tunai | -       | 1,45jt|
+--------------------------------------------------------------------------+
```

---

### 2.6 Laporan Keuangan (`/reports`)

```text
+--------------------------------------------------------------------------+
| Laporan Keuangan                                                         |
| [ Laba Rugi ]  [ Arus Kas ]  [ Aging Piutang & Utang ]  [ Neraca (P2) ]  |
+--------------------------------------------------------------------------+
| Periode: [01 Des 2026 - 31 Des 2026 v] [Proyek: Semua v] [PDF] [CSV]     |
+--------------------------------------------------------------------------+
| LAPORAN LABA RUGI — Toko Maju                                           |
| ------------------------------------------------------------------------ |
| PENDAPATAN                                                               |
|   4101 Pendapatan Usaha                                   Rp 45.000.000  |
|   4199 Diskon Penjualan                                  (Rp  1.000.000) |
| Total Pendapatan Bersih                                   Rp 44.000.000  |
|                                                                          |
| BEBAN OPERASIONAL                                                        |
|   6101 Gaji & Tunjangan                                   Rp 15.000.000  |
|   6103 Listrik, Air & Internet                            Rp  1.800.000  |
|   6104 Transportasi & Operasional                         Rp  2.800.000  |
| Total Beban Operasional                                   Rp 19.600.000  |
| ------------------------------------------------------------------------ |
| LABA BERSIH                                               Rp 24.400.000  |
+--------------------------------------------------------------------------+
```

---

## 3. Inventaris Layar MVP & Peta Endpoint REST API (`/api/v1/*`)

| Layar / Fitur | Route Web/PWA | Endpoint API Utama |
| :--- | :--- | :--- |
| **Login & Daftar** | `/login`, `/register` | `POST /api/v1/auth/login`, `POST /api/v1/auth/register`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me` |
| **Onboarding Preset Bisnis** | `/onboarding` | `POST /api/v1/businesses`, `GET /api/v1/businesses`, `PATCH /api/v1/businesses/:id` |
| **Dashboard Ringkasan** | `/dashboard` | `GET /api/v1/reports/dashboard?period=...` |
| **Daftar & Detail Invoice** | `/invoices`, `/invoices/[id]` | `GET /api/v1/invoices`, `GET /api/v1/invoices/:id`, `PATCH /api/v1/invoices/:id`, `POST /api/v1/invoices/:id/issue`, `POST /api/v1/invoices/:id/void`, `GET /api/v1/invoices/:id/pdf`, `POST /api/v1/invoices/:id/convert` *(Quotation→Invoice)* |
| **Buat Invoice / Quotation** | `/invoices/new` | `POST /api/v1/invoices` |
| **Halaman Invoice Publik** | `/p/inv/[token]` | `GET /api/v1/public/invoices/[token]`, `GET /api/v1/public/invoices/[token]/pdf` |
| **Catat & Riwayat Pembayaran** | Drawer pada `/invoices/[id]` & `/expenses` | `POST /api/v1/payments`, `GET /api/v1/payments`, `POST /api/v1/payments/:id/void`, `GET /api/v1/payments/:id/receipt-pdf` |
| **Kas & Bank** | `/cashbook` | `GET /api/v1/accounts/financial`, `POST /api/v1/accounts/financial`, `GET /api/v1/cash-transactions`, `POST /api/v1/cash-transactions`, `POST /api/v1/cash-transactions/:id/void` |
| **Biaya & Utang Usaha** | `/expenses` | `GET /api/v1/expenses`, `POST /api/v1/expenses`, `POST /api/v1/expenses/:id/void` |
| **Unggah Foto Struk / Logo** | Modal Biaya / Pengaturan | `POST /api/v1/uploads` |
| **Kontak (Customer/Supplier)** | `/contacts` | `GET/POST /api/v1/contacts`, `PATCH/DELETE /api/v1/contacts/:id` *(soft disable)* |
| **Produk & Jasa** | `/products` | `GET/POST /api/v1/products`, `PATCH/DELETE /api/v1/products/:id` |
| **Laporan Keuangan** | `/reports` | `GET /api/v1/reports/profit-loss`, `GET /api/v1/reports/cash-flow`, `GET /api/v1/reports/aging` (`?format=json\|csv\|pdf`) |
| **Pengaturan (Profil, Pajak, CoA, Tim, Proyek)** | `/settings` | `GET/POST/PATCH /api/v1/tax-rates`, `/api/v1/accounts`, `/api/v1/cost-centers`, `/api/v1/businesses/:id/members`, `GET /api/v1/audit-logs` |
| **Health Check** | — | `GET /api/v1/health` |

---

## 4. Kriteria Penerimaan MVP (*Definition of Done* Phase 1)

1. Pengguna dapat melakukan onboarding dengan salah satu dari 5 preset jenis usaha dan langsung memiliki CoA, akun kas pertama, dan tarif pajak default.
2. Seluruh transaksi (`Invoice Issued`, `Payment`, `Cash In/Out/Transfer`, `Expense Paid/Unpaid`, `Void`) menghasilkan jurnal *double-entry* yang **selalu seimbang** (`Debit == Kredit`) secara atomik.
3. Halaman publik `/p/inv/[token]` dapat dibuka di browser HP tanpa login, menampilkan PDF yang rapi, dan tombol **Kirim WhatsApp** membuka pesan terformat lengkap dengan tautan tagihan.
4. Aplikasi nyaman digunakan di viewport `390x844` (Mobile PWA) maupun `1440x900` (Desktop), lolos instalasi PWA (*manifest + service worker*), serta mendukung foto struk langsung dari kamera HP.
5. Laporan **Laba Rugi**, **Arus Kas**, dan **Aging Piutang/Utang** mencerminkan seluruh transaksi secara *real-time* dan dapat diekspor ke CSV dan PDF.
6. Proyek dapat dijalankan dengan `docker compose up` dalam mode `single_tenant` maupun dikonfigurasi ke mode `saas` hanya lewat variabel lingkungan.
