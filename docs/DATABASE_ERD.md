# Desain Database & ERD — Kasku

Dokumen ini mendefinisikan skema **PostgreSQL** (siap diterapkan ke `prisma/schema.prisma`), relasi antar entitas, aturan presisi finansial, **matriks jurnal otomatis (*double-entry*)**, serta *Chart of Accounts (CoA)* bawaan per preset jenis usaha.

---

## 1. Konvensi & Aturan Data Global

- **Primary Key:** `UUID` (`gen_random_uuid()` atau `uuid()` di Prisma) agar aman untuk multi-tenant, tidak mudah ditebak di URL, dan siap sinkronisasi *offline-first* di mobile masa depan.
- **Presisi Moneter:** Seluruh kolom nominal uang menggunakan **`DECIMAL(18,2)`**. **Dilarang menggunakan `FLOAT` / `DOUBLE`.**
- **Presisi Tarif Pajak & Kuantitas:** Tarif pajak menggunakan `DECIMAL(5,2)` dan kuantitas item menggunakan `DECIMAL(14,4)` (mendukung pecahan mis. `1.5 kg`, `2.25 jam`).
- **Isolasi Tenant:** Setiap tabel operasional dan master memiliki kolom `business_id UUID NOT NULL REFERENCES businesses(id)` serta index komposit yang diawali `business_id`.
- **Timestamp & Soft/Void Lifecycle:** Semua tabel memiliki `created_at` dan `updated_at` bertipe `TIMESTAMPTZ` (disimpan UTC, ditampilkan sesuai zona waktu bisnis, default `Asia/Jakarta`). Transaksi keuangan yang sudah diposting tidak di-*delete* secara fisik, melainkan di-*mark* `VOID`.

---

## 2. Diagram Entity-Relationship (ERD)

```mermaid
erDiagram
    users ||--o{ business_members : "joins"
    businesses ||--o{ business_members : "has"
    businesses ||--o{ audit_logs : "records"
    businesses ||--o{ number_sequences : "tracks"
    businesses ||--o{ cost_centers : "owns"

    businesses ||--o{ accounts : "defines"
    accounts ||--o| financial_accounts : "linked_to"
    businesses ||--o{ journal_entries : "posts"
    cost_centers ||--o{ journal_entries : "tags"
    journal_entries ||--|{ journal_lines : "contains"
    accounts ||--o{ journal_lines : "affects"

    businesses ||--o{ contacts : "manages"
    businesses ||--o{ products : "catalogs"
    businesses ||--o{ tax_rates : "configures"
    accounts ||--o{ products : "income_or_expense"

    businesses ||--o{ invoices : "issues"
    contacts ||--o{ invoices : "billed_to"
    cost_centers ||--o{ invoices : "assigned_to"
    invoices ||--|{ invoice_items : "lists"
    products ||--o{ invoice_items : "references"
    tax_rates ||--o{ invoice_items : "applies"

    businesses ||--o{ payments : "receives"
    contacts ||--o{ payments : "from_contact"
    financial_accounts ||--o{ payments : "deposited_to"
    payments ||--|{ payment_allocations : "allocates"
    invoices ||--o{ payment_allocations : "settled_by"

    businesses ||--o{ cash_transactions : "logs"
    financial_accounts ||--o{ cash_transactions : "from_or_to"
    accounts ||--o{ cash_transactions : "counterpart"
    contacts ||--o{ cash_transactions : "with_contact"

    businesses ||--o{ expenses : "incurs"
    contacts ||--o{ expenses : "paid_to"
    accounts ||--o{ expenses : "expense_cat"
    financial_accounts ||--o{ expenses : "paid_from"
    cost_centers ||--o{ expenses : "costed_to"
    tax_rates ||--o{ expenses : "taxed_by"
    payments ||--o{ payment_allocations : "applies_to_exp"
    expenses ||--o{ payment_allocations : "exp_settled_by"
```

---

## 3. Spesifikasi Detail Tabel PostgreSQL

### 3.1 Identitas, Tenancy & Konfigurasi

#### `users`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID unik pengguna |
| `email` | `VARCHAR(255)` | UNIQUE, NOT NULL | Email login (disimpan lowercase) |
| `password_hash` | `VARCHAR(255)` | NOT NULL | Hash Argon2 / bcrypt |
| `full_name` | `VARCHAR(150)` | NOT NULL | Nama lengkap |
| `phone` | `VARCHAR(30)` | NULL | Nomor HP / WhatsApp |
| `is_platform_admin` | `BOOLEAN` | DEFAULT false | Super-admin mode SaaS (Phase 3) |
| `is_active` | `BOOLEAN` | DEFAULT true | Status akun |
| `last_login_at` | `TIMESTAMPTZ` | NULL | Waktu login terakhir |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NOT NULL | Audit waktu |

#### `businesses`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID tenant / entitas usaha |
| `name` | `VARCHAR(150)` | NOT NULL | Nama usaha |
| `slug` | `VARCHAR(100)` | UNIQUE, NOT NULL | Identitas singkat unik |
| `business_type` | `ENUM` | NOT NULL | `SERVICE`, `TRADING`, `FNB`, `PROJECT`, `MICRO` |
| `npwp` | `VARCHAR(30)` | NULL | Nomor pajak opsional |
| `email` / `phone` | `VARCHAR` | NULL | Kontak bisnis pada invoice |
| `address` | `TEXT` | NULL | Alamat lengkap pada invoice |
| `logo_url` | `VARCHAR(500)` | NULL | Logo di dokumen & header |
| `signature_url` | `VARCHAR(500)` | NULL | Tanda tangan digital / stempel |
| `brand_color` | `VARCHAR(20)` | DEFAULT `'#0F766E'` | Warna aksen invoice & white-label |
| `currency` | `CHAR(3)` | DEFAULT `'IDR'` | Mata uang dasar |
| `timezone` | `VARCHAR(50)` | DEFAULT `'Asia/Jakarta'` | Zona waktu tampilan & cut-off tanggal |
| `lock_date` | `DATE` | NULL | Tanggal tutup buku (jurnal ≤ tanggal ini dikunci) |
| `enabled_modules_json` | `JSONB` | NOT NULL | Toggle modul aktif per jenis usaha |
| `settings_json` | `JSONB` | NOT NULL | Catatan default invoice, prefix nomor, info rekening, dll. |
| `plan_code` | `VARCHAR(30)` | DEFAULT `'FREE'` | Disiapkan untuk paket SaaS (Phase 3) |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NOT NULL | Audit waktu |

#### `business_members`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID keanggotaan |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `user_id` | `UUID` | FK → `users.id` | Pengguna |
| `role` | `ENUM` | NOT NULL | `OWNER`, `FINANCE`, `STAFF`, `VIEWER` |
| `status` | `ENUM` | DEFAULT `'ACTIVE'` | `INVITED`, `ACTIVE`, `SUSPENDED` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NOT NULL | Audit waktu |
- **Unique Constraint:** `(business_id, user_id)`

#### `number_sequences`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID urutan |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `doc_type` | `VARCHAR(30)` | NOT NULL | `INVOICE`, `QUOTATION`, `PAYMENT`, `EXPENSE`, `CASH_TX`, `JOURNAL` |
| `period_key` | `VARCHAR(10)` | NOT NULL | Format mis. `2026-12` atau `ALL` |
| `prefix_pattern` | `VARCHAR(60)` | NOT NULL | Mis. `INV/{YYYY}/{MM}/{SEQ:4}` |
| `last_number` | `INTEGER` | DEFAULT 0 | Nomor urut terakhir (di-lock via `FOR UPDATE`) |
- **Unique Constraint:** `(business_id, doc_type, period_key)`

#### `audit_logs`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID log |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `user_id` | `UUID` | FK → `users.id`, NULL | Pelaku aksi (NULL bila webhook/sistem) |
| `action` | `VARCHAR(60)` | NOT NULL | Mis. `INVOICE_ISSUED`, `INVOICE_VOIDED`, `PAYMENT_CREATED` |
| `entity_type` | `VARCHAR(40)` | NOT NULL | Nama entitas |
| `entity_id` | `UUID` | NOT NULL | ID record terdampak |
| `before_json` | `JSONB` | NULL | State sebelum perubahan |
| `after_json` | `JSONB` | NULL | State sesudah perubahan |
| `ip_address` | `VARCHAR(45)` | NULL | IP klien |
| `user_agent` | `VARCHAR(255)` | NULL | Perangkat/browser |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | Waktu kejadian (append-only) |
- **Index:** `(business_id, entity_type, entity_id)`, `(business_id, created_at DESC)`

---

### 3.2 Inti Akuntansi (*Double-Entry*) & Kas/Bank

#### `accounts` (*Chart of Accounts / CoA*)
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID akun |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `code` | `VARCHAR(20)` | NOT NULL | Kode akun (mis. `1101`, `4101`, `5101`) |
| `name` | `VARCHAR(120)` | NOT NULL | Nama akun |
| `category` | `ENUM` | NOT NULL | `ASSET`, `LIABILITY`, `EQUITY`, `REVENUE`, `COGS`, `EXPENSE` |
| `sub_category` | `VARCHAR(40)` | NULL | Mis. `CASH_BANK`, `RECEIVABLE`, `INVENTORY`, `PAYABLE`, `TAX_OUT`, `TAX_IN`, `OPERATING_EXPENSE` |
| `normal_balance` | `ENUM` | NOT NULL | `DEBIT` (`ASSET`, `COGS`, `EXPENSE`) / `CREDIT` (`LIABILITY`, `EQUITY`, `REVENUE`) |
| `parent_id` | `UUID` | FK → `accounts.id`, NULL | Hierarki akun opsional |
| `is_system` | `BOOLEAN` | DEFAULT false | Melindungi akun kunci dari penghapusan |
| `system_key` | `VARCHAR(40)` | NULL | Penanda internal (mis. `AR_DEFAULT`, `AP_DEFAULT`, `SALES_DEFAULT`, `DISCOUNT_SALES`, `EQUITY_OPENING`) |
| `is_active` | `BOOLEAN` | DEFAULT true | Status aktif |
- **Unique Constraint:** `(business_id, code)` dan `(business_id, system_key)` (parsial saat `NOT NULL`).

#### `financial_accounts` (Dompet Kas / Bank / E-Wallet)
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID akun finansial |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `account_id` | `UUID` | UNIQUE, FK → `accounts.id` | Relasi 1:1 ke akun `CASH_BANK` di CoA |
| `wallet_type` | `ENUM` | NOT NULL | `CASH`, `BANK`, `EWALLET`, `GATEWAY_SETTLEMENT` |
| `name` | `VARCHAR(100)` | NOT NULL | Mis. `Kas Tunai`, `BCA Operasional` |
| `bank_name` | `VARCHAR(80)` | NULL | Nama bank/provider |
| `account_number` | `VARCHAR(50)` | NULL | Nomor rekening |
| `account_holder` | `VARCHAR(120)` | NULL | Nama pemilik rekening |
| `opening_balance` | `DECIMAL(18,2)` | DEFAULT 0.00 | Saldo awal (jurnal saldo awal diposting ke `EQUITY_OPENING`) |
| `opening_balance_date` | `DATE` | NULL | Tanggal saldo awal |
| `show_on_invoice` | `BOOLEAN` | DEFAULT false | Tampilkan otomatis di instruksi bayar invoice |
| `is_active` | `BOOLEAN` | DEFAULT true | Status aktif |

#### `cost_centers` (Proyek / Cabang)
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID *cost center* |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `type` | `ENUM` | NOT NULL | `PROJECT`, `BRANCH`, `DEPARTMENT` |
| `code` | `VARCHAR(30)` | NOT NULL | Kode singkat |
| `name` | `VARCHAR(120)` | NOT NULL | Nama proyek/cabang |
| `budget_amount` | `DECIMAL(18,2)` | NULL | Anggaran opsional (mode `PROJECT`) |
| `is_active` | `BOOLEAN` | DEFAULT true | Status aktif |
- **Unique Constraint:** `(business_id, code)`

#### `journal_entries`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID jurnal |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `entry_no` | `VARCHAR(40)` | NOT NULL | Nomor jurnal (mis. `JRN/2026/12/0001`) |
| `entry_date` | `DATE` | NOT NULL | Tanggal akuntansi |
| `reference_type` | `VARCHAR(40)` | NOT NULL | `INVOICE`, `PAYMENT`, `CASH_TX`, `EXPENSE`, `OPENING_BALANCE`, `MANUAL`, `REVERSAL` |
| `reference_id` | `UUID` | NULL | ID dokumen sumber |
| `memo` | `TEXT` | NULL | Keterangan jurnal |
| `status` | `ENUM` | NOT NULL | `DRAFT`, `POSTED`, `VOID` |
| `reversed_entry_id` | `UUID` | FK → `journal_entries.id`, NULL | Merujuk ke jurnal asli bila ini jurnal pembalik |
| `cost_center_id` | `UUID` | FK → `cost_centers.id`, NULL | Tag proyek/cabang |
| `total_debit` | `DECIMAL(18,2)` | NOT NULL | Denormalisasi terverifikasi = `total_credit` |
| `total_credit` | `DECIMAL(18,2)` | NOT NULL | Denormalisasi terverifikasi |
| `created_by` | `UUID` | FK → `users.id`, NULL | Pembuat |
| `posted_at` | `TIMESTAMPTZ` | NULL | Waktu posting |
- **Unique Constraint:** `(business_id, entry_no)`
- **Index:** `(business_id, entry_date, status)`, `(business_id, reference_type, reference_id)`

#### `journal_lines`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID baris jurnal |
| `business_id` | `UUID` | FK → `businesses.id` | Mempermudah agregasi cepat per tenant |
| `journal_entry_id` | `UUID` | FK → `journal_entries.id` | Header jurnal |
| `account_id` | `UUID` | FK → `accounts.id` | Akun CoA |
| `contact_id` | `UUID` | FK → `contacts.id`, NULL | Opsional untuk Buku Besar Pembantu |
| `debit` | `DECIMAL(18,2)` | DEFAULT 0.00 | Nilai debit (`>= 0`) |
| `credit` | `DECIMAL(18,2)` | DEFAULT 0.00 | Nilai kredit (`>= 0`) |
| `description` | `VARCHAR(255)` | NULL | Keterangan baris |
- **Check Constraint:** `(debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)`
- **Index:** `(business_id, account_id)`, `(journal_entry_id)`

---

### 3.3 Master Data

#### `contacts`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID kontak |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `type` | `ENUM` | NOT NULL | `CUSTOMER`, `SUPPLIER`, `BOTH` |
| `name` | `VARCHAR(150)` | NOT NULL | Nama orang / perusahaan |
| `company_name` | `VARCHAR(150)` | NULL | Nama badan usaha opsional |
| `phone` | `VARCHAR(30)` | NULL | Nomor WA/telepon (format dinormalisasi `628...`) |
| `email` | `VARCHAR(255)` | NULL | Email penagihan |
| `address` | `TEXT` | NULL | Alamat |
| `npwp` | `VARCHAR(30)` | NULL | NPWP opsional |
| `payment_term_days` | `INTEGER` | DEFAULT 14 | Jatuh tempo default (hari) |
| `notes` | `TEXT` | NULL | Catatan internal |
| `is_active` | `BOOLEAN` | DEFAULT true | Status aktif |
- **Index:** `(business_id, type, is_active)`, `(business_id, name)`

#### `products`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID produk/jasa |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `type` | `ENUM` | NOT NULL | `SERVICE`, `GOODS` |
| `sku` | `VARCHAR(50)` | NULL | Kode barang opsional |
| `name` | `VARCHAR(150)` | NOT NULL | Nama produk/jasa |
| `description` | `TEXT` | NULL | Deskripsi default pada baris invoice |
| `unit` | `VARCHAR(30)` | DEFAULT `'pcs'` | Satuan (pcs, paket, jam, hari, kg) |
| `sell_price` | `DECIMAL(18,2)` | DEFAULT 0.00 | Harga jual default |
| `buy_price` | `DECIMAL(18,2)` | DEFAULT 0.00 | Harga beli / HPP estimasi default |
| `track_inventory` | `BOOLEAN` | DEFAULT false | Aktifkan pelacakan stok |
| `current_stock` | `DECIMAL(14,4)` | DEFAULT 0.0000 | Kuantitas stok berjalan |
| `min_stock` | `DECIMAL(14,4)` | NULL | Batas peringatan stok minimum (P2) |
| `income_account_id` | `UUID` | FK → `accounts.id`, NULL | Override akun pendapatan |
| `expense_account_id` | `UUID` | FK → `accounts.id`, NULL | Override akun HPP/biaya |
| `default_tax_rate_id` | `UUID` | FK → `tax_rates.id`, NULL | Pajak default |
| `is_active` | `BOOLEAN` | DEFAULT true | Status aktif |
- **Index:** `(business_id, type, is_active)`, `(business_id, sku)`

#### `tax_rates`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID pajak |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `name` | `VARCHAR(60)` | NOT NULL | Mis. `PPN 11%`, `PPN 12%`, `PPh 23 (2%)`, `PB1 10%` |
| `rate` | `DECIMAL(5,2)` | NOT NULL | Persentase (mis. `11.00`, `2.00`) |
| `tax_type` | `ENUM` | NOT NULL | `ADDITIVE` (menambah tagihan) / `WITHHOLDING` (memotong bayar) |
| `sales_account_id` | `UUID` | FK → `accounts.id` | Akun PPN Keluaran / PPh Dibayar Dimuka |
| `purchase_account_id` | `UUID` | FK → `accounts.id` | Akun PPN Masukan / Utang PPh |
| `is_default` | `BOOLEAN` | DEFAULT false | Default di item baru |
| `is_active` | `BOOLEAN` | DEFAULT true | Status aktif |

---

### 3.4 Modul Invoice & Pembayaran (*Accounts Receivable*)

#### `invoices`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID dokumen |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `doc_type` | `ENUM` | DEFAULT `'INVOICE'` | `QUOTATION`, `INVOICE` |
| `invoice_no` | `VARCHAR(40)` | NOT NULL | Nomor unik per bisnis |
| `contact_id` | `UUID` | FK → `contacts.id` | Pelanggan |
| `cost_center_id` | `UUID` | FK → `cost_centers.id`, NULL | Proyek/cabang opsional |
| `source_quotation_id` | `UUID` | FK → `invoices.id`, NULL | Referensi bila dikonversi dari Quotation |
| `issue_date` | `DATE` | NOT NULL | Tanggal terbit |
| `due_date` | `DATE` | NOT NULL | Tanggal jatuh tempo |
| `status` | `ENUM` | NOT NULL | `DRAFT`, `SENT`, `PARTIAL`, `PAID`, `VOID` *(status `OVERDUE` dihitung otomatis bila `due_date < today` dan `balance_due > 0`)* |
| `currency` | `CHAR(3)` | DEFAULT `'IDR'` | Mata uang |
| `subtotal` | `DECIMAL(18,2)` | DEFAULT 0.00 | Jumlah harga item sebelum diskon & pajak |
| `discount_type` | `ENUM` | NULL | `FIXED`, `PERCENT` |
| `discount_value` | `DECIMAL(18,2)` | DEFAULT 0.00 | Nilai input diskon subtotal |
| `discount_amount` | `DECIMAL(18,2)` | DEFAULT 0.00 | Total nominal diskon (item + subtotal) |
| `tax_amount` | `DECIMAL(18,2)` | DEFAULT 0.00 | Total pajak `ADDITIVE` (mis. PPN) |
| `withholding_amount` | `DECIMAL(18,2)` | DEFAULT 0.00 | Estimasi pajak `WITHHOLDING` (mis. PPh 23) |
| `shipping_amount` | `DECIMAL(18,2)` | DEFAULT 0.00 | Ongkos kirim/biaya lain |
| `total_amount` | `DECIMAL(18,2)` | DEFAULT 0.00 | Nilai tagihan bruto (`subtotal - discount + tax + shipping`) |
| `paid_amount` | `DECIMAL(18,2)` | DEFAULT 0.00 | Total pembayaran diterima + pemotongan PPh diakui |
| `balance_due` | `DECIMAL(18,2)` | DEFAULT 0.00 | Sisa piutang (`total_amount - paid_amount`) |
| `public_token` | `VARCHAR(64)` | UNIQUE, NOT NULL | Token acak aman untuk `/p/inv/[token]` |
| `notes` | `TEXT` | NULL | Catatan kepada pelanggan |
| `terms` | `TEXT` | NULL | Syarat & ketentuan pembayaran |
| `journal_entry_id` | `UUID` | FK → `journal_entries.id`, NULL | Jurnal saat invoice diterbitkan |
| `sent_at` / `paid_at` / `voided_at` | `TIMESTAMPTZ` | NULL | Riwayat lifecycle |
| `void_reason` | `TEXT` | NULL | Alasan pembatalan |
| `created_by` | `UUID` | FK → `users.id` | Pembuat |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NOT NULL | Audit waktu |
- **Unique Constraint:** `(business_id, invoice_no)`
- **Index:** `(business_id, status, due_date)`, `(business_id, contact_id)`, `(public_token)`

#### `invoice_items`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID baris |
| `invoice_id` | `UUID` | FK → `invoices.id` | Header invoice |
| `product_id` | `UUID` | FK → `products.id`, NULL | Opsional (bisa item bebas/*free-text*) |
| `sort_order` | `INTEGER` | DEFAULT 0 | Urutan tampil |
| `item_name` | `VARCHAR(150)` | NOT NULL | Snapshot nama saat diterbitkan |
| `description` | `TEXT` | NULL | Deskripsi detail |
| `quantity` | `DECIMAL(14,4)` | NOT NULL | Kuantitas |
| `unit` | `VARCHAR(30)` | DEFAULT `'pcs'` | Satuan |
| `unit_price` | `DECIMAL(18,2)` | NOT NULL | Harga satuan |
| `discount_amount` | `DECIMAL(18,2)` | DEFAULT 0.00 | Diskon baris |
| `tax_rate_id` | `UUID` | FK → `tax_rates.id`, NULL | Pajak baris (`ADDITIVE`) |
| `tax_amount` | `DECIMAL(18,2)` | DEFAULT 0.00 | Nominal pajak baris |
| `line_total` | `DECIMAL(18,2)` | NOT NULL | `(quantity * unit_price) - discount_amount` |
| `income_account_id` | `UUID` | FK → `accounts.id`, NULL | Akun pendapatan override |

#### `payments`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID pembayaran |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `payment_no` | `VARCHAR(40)` | NOT NULL | Nomor kuitansi (mis. `PAY/2026/12/0001`) |
| `direction` | `ENUM` | NOT NULL | `IN` (pelunasan piutang invoice) / `OUT` (pelunasan utang biaya) |
| `contact_id` | `UUID` | FK → `contacts.id`, NULL | Pelanggan atau supplier |
| `financial_account_id` | `UUID` | FK → `financial_accounts.id` | Rekening kas/bank penerima atau pengirim |
| `payment_date` | `DATE` | NOT NULL | Tanggal bayar |
| `amount` | `DECIMAL(18,2)` | NOT NULL | Uang kas/bank bersih diterima atau dibayarkan |
| `withholding_tax_amount` | `DECIMAL(18,2)` | DEFAULT 0.00 | Potongan PPh 23 (jika ada) |
| `withholding_account_id` | `UUID` | FK → `accounts.id`, NULL | Akun pajak pemotongan |
| `method` | `ENUM` | NOT NULL | `CASH`, `BANK_TRANSFER`, `QRIS`, `VIRTUAL_ACCOUNT`, `EWALLET`, `CREDIT_CARD`, `OTHER` |
| `reference_no` | `VARCHAR(100)` | NULL | No. referensi bank / ID transaksi gateway |
| `proof_url` | `VARCHAR(500)` | NULL | Bukti transfer opsional |
| `notes` | `TEXT` | NULL | Catatan |
| `status` | `ENUM` | DEFAULT `'POSTED'` | `POSTED`, `VOID` |
| `idempotency_key` | `VARCHAR(100)` | NULL | Mencegah duplikasi pembayaran/webhook |
| `journal_entry_id` | `UUID` | FK → `journal_entries.id`, NULL | Jurnal terkait |
| `created_by` | `UUID` | FK → `users.id`, NULL | Pembuat |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | Waktu input |
- **Unique Constraint:** `(business_id, payment_no)` dan `(business_id, idempotency_key)` (parsial saat `NOT NULL`).

#### `payment_allocations`
Memungkinkan **1 pembayaran melunasi beberapa invoice sekaligus** maupun **1 invoice dibayar bertahap (*partial*)** melalui beberapa pembayaran.
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID alokasi |
| `payment_id` | `UUID` | FK → `payments.id` | Pembayaran |
| `invoice_id` | `UUID` | FK → `invoices.id`, NULL | Terisi jika `direction = IN` |
| `expense_id` | `UUID` | FK → `expenses.id`, NULL | Terisi jika `direction = OUT` |
| `allocated_amount` | `DECIMAL(18,2)` | NOT NULL | Total pelunasan (kas + porsi withholding) |
- **Check Constraint:** Tepat satu dari `invoice_id` atau `expense_id` wajib `NOT NULL`.

---

### 3.5 Modul Kas & Bank serta Biaya (*Cashbook & Expenses*)

#### `cash_transactions`
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID transaksi kas |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `tx_no` | `VARCHAR(40)` | NOT NULL | Nomor transaksi (`CSH/2026/12/0001`) |
| `tx_type` | `ENUM` | NOT NULL | `CASH_IN`, `CASH_OUT`, `TRANSFER` |
| `tx_date` | `DATE` | NOT NULL | Tanggal transaksi |
| `from_financial_account_id` | `UUID` | FK → `financial_accounts.id`, NULL | Rekening asal (`CASH_OUT`, `TRANSFER`) |
| `to_financial_account_id` | `UUID` | FK → `financial_accounts.id`, NULL | Rekening tujuan (`CASH_IN`, `TRANSFER`) |
| `counterpart_account_id` | `UUID` | FK → `accounts.id`, NULL | Akun lawan (`CASH_IN` pendapatan/modal, `CASH_OUT` beban/prive) |
| `contact_id` | `UUID` | FK → `contacts.id`, NULL | Pihak terkait opsional |
| `cost_center_id` | `UUID` | FK → `cost_centers.id`, NULL | Proyek/cabang opsional |
| `amount` | `DECIMAL(18,2)` | NOT NULL | Nominal transaksi (`> 0`) |
| `description` | `VARCHAR(255)` | NOT NULL | Uraian transaksi |
| `receipt_url` | `VARCHAR(500)` | NULL | Lampiran bukti/struk |
| `status` | `ENUM` | DEFAULT `'POSTED'` | `POSTED`, `VOID` |
| `journal_entry_id` | `UUID` | FK → `journal_entries.id`, NULL | Jurnal terkait |
| `created_by` | `UUID` | FK → `users.id` | Pembuat |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | Waktu input |
- **Unique Constraint:** `(business_id, tx_no)`
- **Index:** `(business_id, tx_date, tx_type, status)`

#### `expenses` (Biaya Operasional & Tagihan Supplier)
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID biaya |
| `business_id` | `UUID` | FK → `businesses.id` | Bisnis |
| `expense_no` | `VARCHAR(40)` | NOT NULL | Nomor biaya (`EXP/2026/12/0001`) |
| `expense_date` | `DATE` | NOT NULL | Tanggal pengakuan biaya |
| `due_date` | `DATE` | NULL | Jatuh tempo (jika belum dibayar / utang usaha) |
| `contact_id` | `UUID` | FK → `contacts.id`, NULL | Vendor/supplier opsional |
| `expense_account_id` | `UUID` | FK → `accounts.id` | Kategori beban / HPP |
| `financial_account_id` | `UUID` | FK → `financial_accounts.id`, NULL | Diisi bila langsung dibayar lunas saat dicatat |
| `cost_center_id` | `UUID` | FK → `cost_centers.id`, NULL | Proyek/cabang opsional |
| `tax_rate_id` | `UUID` | FK → `tax_rates.id`, NULL | PPN Masukan opsional |
| `amount` | `DECIMAL(18,2)` | NOT NULL | Nominal biaya sebelum pajak |
| `tax_amount` | `DECIMAL(18,2)` | DEFAULT 0.00 | Nominal pajak masukan |
| `total_amount` | `DECIMAL(18,2)` | NOT NULL | `amount + tax_amount` |
| `paid_amount` | `DECIMAL(18,2)` | DEFAULT 0.00 | Total sudah dibayar |
| `balance_due` | `DECIMAL(18,2)` | NOT NULL | Sisa utang (`total_amount - paid_amount`) |
| `payment_status` | `ENUM` | NOT NULL | `PAID`, `UNPAID`, `PARTIAL`, `VOID` |
| `description` | `VARCHAR(255)` | NOT NULL | Rincian biaya |
| `receipt_url` | `VARCHAR(500)` | NULL | Foto struk/nota |
| `journal_entry_id` | `UUID` | FK → `journal_entries.id`, NULL | Jurnal terkait |
| `created_by` | `UUID` | FK → `users.id` | Pembuat |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NOT NULL | Audit waktu |
- **Unique Constraint:** `(business_id, expense_no)`
- **Index:** `(business_id, payment_status, due_date)`, `(business_id, expense_date)`

---

## 4. Matriks Posting Jurnal Otomatis (*Double-Entry Matrix*)

Seluruh nominal dihitung dengan presisi `DECIMAL(18,2)` dan wajib menghasilkan `Total Debit == Total Kredit`:

| Peristiwa / Transaksi | Akun Debit | Akun Kredit | Catatan |
| :--- | :--- | :--- | :--- |
| **Saldo Awal Kas/Bank** (`opening_balance > 0`) | `11xx` Kas / Bank | `3102` Ekuitas Saldo Awal | Diposting saat akun kas dibuat dengan saldo awal. |
| **Invoice Terbit — Tanpa Pajak** | `1201` Piutang Usaha (`total_amount`) | `4101` Pendapatan Usaha (`total_amount`) | `DRAFT` belum membentuk jurnal; jurnal terbentuk saat status menjadi `SENT`. |
| **Invoice Terbit — Dengan Diskon & PPN 11%** | `1201` Piutang Usaha (`total_amount`)<br>`4199` Diskon Penjualan (`discount_amount`) | `4101` Pendapatan Usaha (`subtotal + shipping`)<br>`2201` Utang PPN Keluaran (`tax_amount`) | Bila *business* memilih metode diskon langsung mengurangi pendapatan, cukup kredit pendapatan neto. |
| **Invoice Barang — Pengakuan HPP** *(Phase 2)* | `5101` HPP / Beban Pokok (`cost_total`) | `1301` Persediaan Barang (`cost_total`) | Aktif saat `track_inventory = true`. |
| **Pembayaran Invoice — Penuh / Sebagian** | `11xx` Kas / Bank (`amount`) | `1201` Piutang Usaha (`amount`) | Mengurangi `balance_due` invoice. |
| **Pembayaran Invoice — Potong PPh 23 (2%)** | `11xx` Kas / Bank (`net_received`)<br>`1401` PPh 23 Dibayar Dimuka (`withholding`) | `1201` Piutang Usaha (`net_received + withholding`) | Total alokasi menutup tagihan bruto secara tepat. |
| **Kas Masuk Langsung (`CASH_IN`)** | `11xx` Kas / Bank Tujuan | `4xxx` Pendapatan Lain / `3101` Modal Pemilik | Langsung masuk tanpa melalui piutang. |
| **Biaya Langsung Lunas (`PAID`)** | `6xxx` Beban Operasional (`amount`)<br>`1402` PPN Masukan (`tax_amount`, jika ada) | `11xx` Kas / Bank (`total_amount`) | Tidak lewat utang usaha; muncul di Arus Kas & Laba Rugi. |
| **Biaya Belum Dibayar (`UNPAID` / Utang)** | `6xxx` Beban Operasional (`amount`)<br>`1402` PPN Masukan (`tax_amount`, jika ada) | `2101` Utang Usaha (`total_amount`) | Masuk Aging Utang & Laba Rugi (basis akrual). |
| **Pelunasan Utang Biaya (`PAYMENT OUT`)** | `2101` Utang Usaha (`allocated_amount`) | `11xx` Kas / Bank (`amount`) | Mengurangi `balance_due` biaya & muncul di Arus Kas keluar. |
| **Transfer Antar Kas/Bank (`TRANSFER`)** | `11xx` Kas / Bank Tujuan | `11xx` Kas / Bank Asal | **Tidak** memengaruhi Laba Rugi (bukan pendapatan/biaya). |
| **Void / Pembatalan Transaksi `POSTED`** | *Kebalikan persis dari baris Kredit jurnal asli* | *Kebalikan persis dari baris Debit jurnal asli* | Disimpan sebagai `journal_entries` baru dengan `reversed_entry_id` terisi. |

---

## 5. Seed Default *Chart of Accounts (CoA)* & Preset Jenis Usaha

Setiap bisnis baru otomatis mendapatkan kerangka CoA standar Indonesia (ringkas, bersih, dan mudah diperluas):

### 5.1 Struktur CoA Dasar (Semua Preset)
- **`1xxx` — Aset (`ASSET`, normal `DEBIT`)**
  - `1101` Kas Tunai (`CASH_BANK`, `CASH_DEFAULT`)
  - `1102` Bank Operasional (`CASH_BANK`)
  - `1201` Piutang Usaha (`RECEIVABLE`, `AR_DEFAULT`)
  - `1401` Pajak Dibayar Dimuka — PPh 23 (`TAX_IN`, `PPH23_PREPAID`)
  - `1402` Pajak Masukan — PPN Masukan (`TAX_IN`, `PPN_IN`)
- **`2xxx` — Kewajiban (`LIABILITY`, normal `CREDIT`)**
  - `2101` Utang Usaha (`PAYABLE`, `AP_DEFAULT`)
  - `2201` Utang Pajak — PPN Keluaran (`TAX_OUT`, `PPN_OUT`)
  - `2202` Utang Pajak — PPh (`TAX_OUT`, `PPH_PAYABLE`)
- **`3xxx` — Ekuitas (`EQUITY`, normal `CREDIT`)**
  - `3101` Modal Pemilik (`EQUITY`, `EQUITY_CAPITAL`)
  - `3102` Saldo Awal Ekuitas (`EQUITY`, `EQUITY_OPENING`)
  - `3201` Laba Ditahan (`EQUITY`, `RETAINED_EARNINGS`)
  - `3301` Prive / Penarikan Pemilik (`EQUITY`, `DRAWING`)
- **`4xxx` — Pendapatan (`REVENUE`, normal `CREDIT`)**
  - `4101` Pendapatan Usaha (`REVENUE`, `SALES_DEFAULT`)
  - `4199` Diskon Penjualan (`REVENUE`, `DISCOUNT_SALES`, kontra-pendapatan)
  - `4201` Pendapatan Lain-lain (`REVENUE`)
- **`6xxx` — Beban Operasional (`EXPENSE`, normal `DEBIT`)**
  - `6101` Gaji & Tunjangan
  - `6102` Sewa Tempat / Kantor
  - `6103` Listrik, Air & Internet
  - `6104` Transportasi & Operasional Lapangan
  - `6105` Pemasaran & Iklan
  - `6106` Perlengkapan Kantor & Software
  - `6107` Biaya Bank & Admin Transaksi
  - `6199` Beban Operasional Lain-lain

### 5.2 Penyesuaian Otomatis per Preset `business_type`
| Preset | Tambahan Akun Khusus | Konfigurasi `enabled_modules_json` Default |
| :--- | :--- | :--- |
| **`SERVICE`** | `4101` diubah label ke *Pendapatan Jasa*; tambah `6108` *Beban Subkontraktor / Freelance* & `1401` PPh 23 aktif default. | `invoices: true, quotations: true, cashbook: true, expenses: true, cost_centers: true, inventory: false` |
| **`TRADING`** | Tambah `1301` *Persediaan Barang Dagang* & `5101` *HPP / Pembelian Barang Dagang* (`COGS`). | `invoices: true, quotations: true, cashbook: true, expenses: true, inventory: true, cost_centers: false` |
| **`FNB`** | Tambah `5101` *Belanja Bahan Baku* (`COGS`), `4101` *Penjualan Makanan & Minuman*, `2203` *Utang PB1 (10%)*. | `invoices: true, quotations: false, cashbook: true, expenses: true, inventory: false, cost_centers: false` |
| **`PROJECT`** | Tambah `5101` *Biaya Langsung Proyek* (`COGS`), `2102` *Uang Muka / DP Pelanggan* (opsional P2). | `invoices: true, quotations: true, cashbook: true, expenses: true, cost_centers: true, inventory: false` |
| **`MICRO`** | CoA disederhanakan pada tampilan UI (disembunyikan dalam mode kategori ramah awam: *Jualan*, *Modal*, *Belanja*, *Gaji*, *Listrik*). | `invoices: true, quotations: false, cashbook: true, expenses: true, inventory: false, cost_centers: false` |
