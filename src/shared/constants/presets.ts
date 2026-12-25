export type BusinessTypeCode =
  | "SERVICE"
  | "TRADING"
  | "FNB"
  | "PROJECT"
  | "MICRO";

export interface EnabledModules {
  invoices: boolean;
  quotations: boolean;
  cashbook: boolean;
  expenses: boolean;
  inventory: boolean;
  cost_centers: boolean;
}

export interface PresetAccountSeed {
  code: string;
  name: string;
  category: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "COGS" | "EXPENSE";
  subCategory?: string;
  normalBalance: "DEBIT" | "CREDIT";
  isSystem?: boolean;
  systemKey?: string;
}

export interface PresetTaxSeed {
  name: string;
  rate: string;
  taxType: "ADDITIVE" | "WITHHOLDING";
  salesSystemKey: string;
  purchaseSystemKey: string;
  isDefault?: boolean;
}

export interface BusinessPreset {
  code: BusinessTypeCode;
  label: string;
  subtitle: string;
  description: string;
  icon: "Briefcase" | "Package" | "Utensils" | "HardHat" | "Store";
  enabledModules: EnabledModules;
  highlights: string[];
  accountOverrides: Record<string, string>;
  extraAccounts: PresetAccountSeed[];
  extraTaxes: PresetTaxSeed[];
}

export const BASE_COA_ACCOUNTS: PresetAccountSeed[] = [
  // Aset
  {
    code: "1101",
    name: "Kas Tunai",
    category: "ASSET",
    subCategory: "CASH_BANK",
    normalBalance: "DEBIT",
    isSystem: true,
    systemKey: "CASH_DEFAULT",
  },
  {
    code: "1102",
    name: "Bank Operasional",
    category: "ASSET",
    subCategory: "CASH_BANK",
    normalBalance: "DEBIT",
    isSystem: false,
  },
  {
    code: "1201",
    name: "Piutang Usaha",
    category: "ASSET",
    subCategory: "RECEIVABLE",
    normalBalance: "DEBIT",
    isSystem: true,
    systemKey: "AR_DEFAULT",
  },
  {
    code: "1401",
    name: "Pajak Dibayar Dimuka - PPh 23",
    category: "ASSET",
    subCategory: "TAX_IN",
    normalBalance: "DEBIT",
    isSystem: true,
    systemKey: "PPH23_PREPAID",
  },
  {
    code: "1402",
    name: "PPN Masukan",
    category: "ASSET",
    subCategory: "TAX_IN",
    normalBalance: "DEBIT",
    isSystem: true,
    systemKey: "PPN_IN",
  },
  // Kewajiban
  {
    code: "2101",
    name: "Utang Usaha",
    category: "LIABILITY",
    subCategory: "PAYABLE",
    normalBalance: "CREDIT",
    isSystem: true,
    systemKey: "AP_DEFAULT",
  },
  {
    code: "2201",
    name: "Utang PPN Keluaran",
    category: "LIABILITY",
    subCategory: "TAX_OUT",
    normalBalance: "CREDIT",
    isSystem: true,
    systemKey: "PPN_OUT",
  },
  {
    code: "2202",
    name: "Utang PPh",
    category: "LIABILITY",
    subCategory: "TAX_OUT",
    normalBalance: "CREDIT",
    isSystem: true,
    systemKey: "PPH_PAYABLE",
  },
  // Ekuitas
  {
    code: "3101",
    name: "Modal Pemilik",
    category: "EQUITY",
    subCategory: "EQUITY",
    normalBalance: "CREDIT",
    isSystem: true,
    systemKey: "EQUITY_CAPITAL",
  },
  {
    code: "3102",
    name: "Saldo Awal Ekuitas",
    category: "EQUITY",
    subCategory: "EQUITY",
    normalBalance: "CREDIT",
    isSystem: true,
    systemKey: "EQUITY_OPENING",
  },
  {
    code: "3201",
    name: "Laba Ditahan",
    category: "EQUITY",
    subCategory: "EQUITY",
    normalBalance: "CREDIT",
    isSystem: true,
    systemKey: "RETAINED_EARNINGS",
  },
  {
    code: "3301",
    name: "Prive / Penarikan Pemilik",
    category: "EQUITY",
    subCategory: "EQUITY",
    normalBalance: "DEBIT",
    isSystem: true,
    systemKey: "DRAWING",
  },
  // Pendapatan
  {
    code: "4101",
    name: "Pendapatan Usaha",
    category: "REVENUE",
    subCategory: "REVENUE",
    normalBalance: "CREDIT",
    isSystem: true,
    systemKey: "SALES_DEFAULT",
  },
  {
    code: "4199",
    name: "Diskon Penjualan",
    category: "REVENUE",
    subCategory: "REVENUE",
    normalBalance: "DEBIT",
    isSystem: true,
    systemKey: "DISCOUNT_SALES",
  },
  {
    code: "4201",
    name: "Pendapatan Lain-lain",
    category: "REVENUE",
    subCategory: "REVENUE",
    normalBalance: "CREDIT",
    isSystem: false,
  },
  // Beban Operasional
  {
    code: "6101",
    name: "Gaji & Tunjangan",
    category: "EXPENSE",
    subCategory: "OPERATING_EXPENSE",
    normalBalance: "DEBIT",
  },
  {
    code: "6102",
    name: "Sewa Tempat / Kantor",
    category: "EXPENSE",
    subCategory: "OPERATING_EXPENSE",
    normalBalance: "DEBIT",
  },
  {
    code: "6103",
    name: "Listrik, Air & Internet",
    category: "EXPENSE",
    subCategory: "OPERATING_EXPENSE",
    normalBalance: "DEBIT",
  },
  {
    code: "6104",
    name: "Transportasi & Operasional Lapangan",
    category: "EXPENSE",
    subCategory: "OPERATING_EXPENSE",
    normalBalance: "DEBIT",
  },
  {
    code: "6105",
    name: "Pemasaran & Iklan",
    category: "EXPENSE",
    subCategory: "OPERATING_EXPENSE",
    normalBalance: "DEBIT",
  },
  {
    code: "6106",
    name: "Perlengkapan Kantor & Software",
    category: "EXPENSE",
    subCategory: "OPERATING_EXPENSE",
    normalBalance: "DEBIT",
  },
  {
    code: "6107",
    name: "Biaya Bank & Admin Transaksi",
    category: "EXPENSE",
    subCategory: "OPERATING_EXPENSE",
    normalBalance: "DEBIT",
  },
  {
    code: "6199",
    name: "Beban Operasional Lain-lain",
    category: "EXPENSE",
    subCategory: "OPERATING_EXPENSE",
    normalBalance: "DEBIT",
    isSystem: true,
    systemKey: "EXPENSE_OTHER",
  },
];

export const BASE_TAX_SEEDS: PresetTaxSeed[] = [
  {
    name: "PPN 11%",
    rate: "11.00",
    taxType: "ADDITIVE",
    salesSystemKey: "PPN_OUT",
    purchaseSystemKey: "PPN_IN",
    isDefault: false,
  },
  {
    name: "PPh 23 (2%)",
    rate: "2.00",
    taxType: "WITHHOLDING",
    salesSystemKey: "PPH23_PREPAID",
    purchaseSystemKey: "PPH_PAYABLE",
    isDefault: false,
  },
];

export const BUSINESS_PRESETS: Record<BusinessTypeCode, BusinessPreset> = {
  SERVICE: {
    code: "SERVICE",
    label: "Jasa & Agensi",
    subtitle: "Konsultan, Freelancer, Studio, IT",
    description:
      "Cocok untuk penawaran harga, tagihan termin/DP, PPh 23, dan pelacakan laba per proyek.",
    icon: "Briefcase",
    enabledModules: {
      invoices: true,
      quotations: true,
      cashbook: true,
      expenses: true,
      inventory: false,
      cost_centers: true,
    },
    highlights: ["Invoice & Penawaran", "PPh 23 siap pakai", "Tag Proyek"],
    accountOverrides: {
      "4101": "Pendapatan Jasa",
    },
    extraAccounts: [
      {
        code: "6108",
        name: "Beban Subkontraktor / Freelance",
        category: "EXPENSE",
        subCategory: "OPERATING_EXPENSE",
        normalBalance: "DEBIT",
      },
    ],
    extraTaxes: [],
  },
  TRADING: {
    code: "TRADING",
    label: "Dagang & Retail",
    subtitle: "Toko, Grosir, Reseller, Distributor",
    description:
      "Lengkap dengan akun Persediaan Barang & HPP untuk memantau stok dan margin penjualan.",
    icon: "Package",
    enabledModules: {
      invoices: true,
      quotations: true,
      cashbook: true,
      expenses: true,
      inventory: true,
      cost_centers: false,
    },
    highlights: ["Invoice & Katalog Barang", "Akun Persediaan & HPP", "Utang Supplier"],
    accountOverrides: {},
    extraAccounts: [
      {
        code: "1301",
        name: "Persediaan Barang Dagang",
        category: "ASSET",
        subCategory: "INVENTORY",
        normalBalance: "DEBIT",
        isSystem: true,
        systemKey: "INVENTORY_DEFAULT",
      },
      {
        code: "5101",
        name: "HPP / Pembelian Barang Dagang",
        category: "COGS",
        subCategory: "COGS",
        normalBalance: "DEBIT",
        isSystem: true,
        systemKey: "COGS_DEFAULT",
      },
    ],
    extraTaxes: [],
  },
  FNB: {
    code: "FNB",
    label: "F&B & Katering",
    subtitle: "Kafe, Resto, Bakery, Katering",
    description:
      "Pencatatan omzet harian cepat, belanja bahan baku, invoice katering/event, dan opsi PB1 10%.",
    icon: "Utensils",
    enabledModules: {
      invoices: true,
      quotations: false,
      cashbook: true,
      expenses: true,
      inventory: false,
      cost_centers: false,
    },
    highlights: ["Kas Harian Cepat", "Belanja Bahan Baku", "Pajak PB1 (10%)"],
    accountOverrides: {
      "4101": "Penjualan Makanan & Minuman",
    },
    extraAccounts: [
      {
        code: "5101",
        name: "Belanja Bahan Baku",
        category: "COGS",
        subCategory: "COGS",
        normalBalance: "DEBIT",
        isSystem: true,
        systemKey: "COGS_DEFAULT",
      },
      {
        code: "2203",
        name: "Utang PB1 (Pajak Restoran)",
        category: "LIABILITY",
        subCategory: "TAX_OUT",
        normalBalance: "CREDIT",
        isSystem: true,
        systemKey: "PB1_PAYABLE",
      },
    ],
    extraTaxes: [
      {
        name: "PB1 10%",
        rate: "10.00",
        taxType: "ADDITIVE",
        salesSystemKey: "PB1_PAYABLE",
        purchaseSystemKey: "EXPENSE_OTHER",
        isDefault: false,
      },
    ],
  },
  PROJECT: {
    code: "PROJECT",
    label: "Proyek & Kontraktor",
    subtitle: "EO, Konstruksi, Interior, Vendor",
    description:
      "Fokus pada tagihan termin, penawaran, alokasi biaya langsung proyek, dan kontrol anggaran.",
    icon: "HardHat",
    enabledModules: {
      invoices: true,
      quotations: true,
      cashbook: true,
      expenses: true,
      inventory: false,
      cost_centers: true,
    },
    highlights: ["Penawaran & Termin", "Biaya Langsung Proyek", "Cost Center Aktif"],
    accountOverrides: {},
    extraAccounts: [
      {
        code: "5101",
        name: "Biaya Langsung Proyek",
        category: "COGS",
        subCategory: "COGS",
        normalBalance: "DEBIT",
        isSystem: true,
        systemKey: "COGS_DEFAULT",
      },
      {
        code: "2102",
        name: "Uang Muka / DP Pelanggan",
        category: "LIABILITY",
        subCategory: "CUSTOMER_DEPOSIT",
        normalBalance: "CREDIT",
      },
    ],
    extraTaxes: [],
  },
  MICRO: {
    code: "MICRO",
    label: "Usaha Mikro (Simpel)",
    subtitle: "Warung, UMKM Rumahan, Online Shop",
    description:
      "Tampilan paling ringkas untuk catat uang masuk/keluar, utang-piutang, dan kirim tagihan WhatsApp.",
    icon: "Store",
    enabledModules: {
      invoices: true,
      quotations: false,
      cashbook: true,
      expenses: true,
      inventory: false,
      cost_centers: false,
    },
    highlights: ["Super Simpel", "Fokus Kas & Tagihan WA", "Tanpa Istilah Rumit"],
    accountOverrides: {
      "4101": "Hasil Penjualan",
    },
    extraAccounts: [],
    extraTaxes: [],
  },
};

export const BUSINESS_PRESET_LIST: BusinessPreset[] = [
  BUSINESS_PRESETS.SERVICE,
  BUSINESS_PRESETS.TRADING,
  BUSINESS_PRESETS.FNB,
  BUSINESS_PRESETS.PROJECT,
  BUSINESS_PRESETS.MICRO,
];
