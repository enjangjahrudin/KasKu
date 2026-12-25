import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { prisma } from "../src/server/db";
import type { BusinessContext } from "../src/server/lib/auth";
import { dec, round2, toMoneyString } from "../src/server/lib/money";
import { createBusinessWithPreset } from "../src/server/modules/businesses/service";
import {
  createCashTransaction,
  createFinancialAccount,
} from "../src/server/modules/cashbook/service";
import {
  createDeliveryNote,
  markDeliveryNoteDelivered,
} from "../src/server/modules/deliveries/service";
import { stampInvoiceEmeterai } from "../src/server/modules/emeterai/service";
import { createExpense } from "../src/server/modules/expenses/service";
import { ensureInventoryAccounts } from "../src/server/modules/inventory/service";
import { createInvoice } from "../src/server/modules/invoices/service";
import { recordPayment } from "../src/server/modules/payments/service";
import {
  createPurchaseOrder,
  receivePurchaseOrder,
} from "../src/server/modules/purchases/service";
import { createRecurringInvoice } from "../src/server/modules/recurring/service";

const ALL_MODULES_ENABLED = {
  invoices: true,
  quotations: true,
  cashbook: true,
  expenses: true,
  inventory: true,
  cost_centers: true,
};

function daysOffsetISO(days: number): string {
  const now = new Date();
  const dt = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days)
  );
  return dt.toISOString().slice(0, 10);
}

function todayDateOnlyUTC(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

async function getAccountBalance(businessId: string, accountId: string) {
  const agg = await prisma.journalLine.aggregate({
    where: {
      businessId,
      accountId,
      journalEntry: { status: "POSTED" },
    },
    _sum: { debit: true, credit: true },
  });
  return dec(agg._sum.debit?.toString() ?? "0").minus(
    dec(agg._sum.credit?.toString() ?? "0")
  );
}

async function main() {
  const email = (process.env.SEED_OWNER_EMAIL || "admin@kasku.local")
    .trim()
    .toLowerCase();
  const password = process.env.SEED_OWNER_PASSWORD || "Admin123!";
  const fullName = process.env.SEED_OWNER_NAME || "Admin Kasku";

  const passwordHash = await bcrypt.hash(password, 12);

  const owner = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      passwordHash,
      fullName,
      isPlatformAdmin: true,
      isActive: true,
    },
  });

  let membership = await prisma.businessMember.findFirst({
    where: { userId: owner.id },
    include: { business: true },
    orderBy: { createdAt: "asc" },
  });

  let business = membership?.business ?? null;

  if (!business || !membership) {
    const createdBiz = await createBusinessWithPreset({
      userId: owner.id,
      name: "CV Kasku Niaga Sejahtera",
      businessType: "TRADING",
      phone: "081234567890",
      email,
      address: "Jl. Jenderal Sudirman Kav. 52, Jakarta Selatan",
      openingCashName: "Kas Operasional",
      openingCashBalance: "15000000.00",
      openingBankName: "Bank BCA Bisnis",
      openingBankAccountNumber: "5480123456",
      openingBankAccountHolder: "CV Kasku Niaga Sejahtera",
      openingBankBalance: "85000000.00",
    });

    business = await prisma.business.update({
      where: { id: createdBiz.id },
      data: {
        npwp: "01.234.567.8-012.000",
        enabledModulesJson: ALL_MODULES_ENABLED as unknown as Prisma.InputJsonValue,
      },
    });

    membership = await prisma.businessMember.findFirstOrThrow({
      where: { businessId: business.id, userId: owner.id },
      include: { business: true },
    });
  } else {
    // Guard idempotensi agar menjalankan script dua kali tidak menggandakan data
    const existingDemoContact = await prisma.contact.findFirst({
      where: {
        businessId: business.id,
        email: "finance@majubersama.co.id",
      },
      select: { id: true },
    });

    if (existingDemoContact) {
      console.log(
        "Data demo sudah tersedia untuk workspace ini. Melewati seeding demo."
      );
      return;
    }

    // Jika workspace masih default dari seed.ts, lengkapi profil & saldo awal demo
    business = await prisma.business.update({
      where: { id: business.id },
      data: {
        name: "CV Kasku Niaga Sejahtera",
        businessType: "TRADING",
        phone: business.phone || "081234567890",
        email: business.email || email,
        address:
          business.address || "Jl. Jenderal Sudirman Kav. 52, Jakarta Selatan",
        npwp: business.npwp || "01.234.567.8-012.000",
        enabledModulesJson: ALL_MODULES_ENABLED as unknown as Prisma.InputJsonValue,
      },
    });
  }

  await ensureInventoryAccounts(prisma, business.id);

  const ctx: BusinessContext = {
    user: owner,
    business,
    membership,
    role: "OWNER",
  };

  // Siapkan dompet Kas & Bank BCA Bisnis jika workspace berasal dari seed.ts kosong
  let wallets = await prisma.financialAccount.findMany({
    where: { businessId: business.id, isActive: true },
    orderBy: { createdAt: "asc" },
  });

  let cashWallet = wallets.find((w) => w.walletType === "CASH");
  let bankWallet = wallets.find((w) => w.walletType === "BANK");

  if (!cashWallet) {
    const createdCash = await createFinancialAccount(ctx, {
      walletType: "CASH",
      name: "Kas Operasional",
      openingBalance: "15000000.00",
      showOnInvoice: false,
    });
    cashWallet = await prisma.financialAccount.findUniqueOrThrow({
      where: { id: createdCash.id },
    });
  } else {
    const cashBal = await getAccountBalance(business.id, cashWallet.accountId);
    if (cashBal.isZero()) {
      const openingEquity = await prisma.account.findFirst({
        where: { businessId: business.id, systemKey: "EQUITY_OPENING" },
      });
      if (openingEquity) {
        await createCashTransaction(ctx, {
          txType: "CASH_IN",
          txDate: daysOffsetISO(-40),
          toFinancialAccountId: cashWallet.id,
          counterpartAccountId: openingEquity.id,
          amount: "15000000.00",
          description: "Modal awal kas operasional (demo)",
        });
      }
    }
  }

  if (!bankWallet) {
    const createdBank = await createFinancialAccount(ctx, {
      walletType: "BANK",
      name: "Bank BCA Bisnis",
      bankName: "BCA",
      accountNumber: "5480123456",
      accountHolder: "CV Kasku Niaga Sejahtera",
      openingBalance: "85000000.00",
      showOnInvoice: true,
    });
    bankWallet = await prisma.financialAccount.findUniqueOrThrow({
      where: { id: createdBank.id },
    });
  }

  // Ambil tarif PPN keluaran/masukan default (ADDITIVE) & akun beban
  const ppn = await prisma.taxRate.findFirst({
    where: {
      businessId: business.id,
      taxType: "ADDITIVE",
      isActive: true,
    },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });

  const expenseAccounts = await prisma.account.findMany({
    where: {
      businessId: business.id,
      category: "EXPENSE",
      isActive: true,
    },
    orderBy: { code: "asc" },
  });

  if (expenseAccounts.length === 0) {
    throw new Error("Akun beban (category EXPENSE) belum tersedia pada COA bisnis.");
  }

  const primaryExpenseAcc =
    expenseAccounts.find((a) => a.name.toLowerCase().includes("server")) ??
    expenseAccounts.find((a) => a.name.toLowerCase().includes("operasional")) ??
    expenseAccounts[0];
  const secondaryExpenseAcc =
    expenseAccounts.find((a) => a.id !== primaryExpenseAcc.id) ??
    primaryExpenseAcc;

  // 1. Cost Center / Proyek
  const costCenter = await prisma.costCenter.upsert({
    where: {
      businessId_code: {
        businessId: business.id,
        code: "PRJ-Q1",
      },
    },
    update: {},
    create: {
      businessId: business.id,
      code: "PRJ-Q1",
      name: "Proyek Implementasi Jaringan Q1",
      type: "PROJECT",
      budgetAmount: "45000000.00",
      isActive: true,
    },
  });

  // 2. Kontak (3 Pelanggan + 2 Supplier)
  const [custMaju, custKarya, custKlinik, supDist, supCloud] = await Promise.all([
    prisma.contact.create({
      data: {
        businessId: business.id,
        type: "CUSTOMER",
        name: "Budi Santoso",
        companyName: "PT Maju Bersama Teknologi",
        phone: "6281210001001",
        email: "finance@majubersama.co.id",
        npwp: "02.345.678.9-011.000",
        address: "Gedung Cyber 2 Lt. 10, Jl. HR Rasuna Said, Jakarta Selatan",
        paymentTermDays: 14,
      },
    }),
    prisma.contact.create({
      data: {
        businessId: business.id,
        type: "CUSTOMER",
        name: "Siti Rahmawati",
        companyName: "CV Karya Mandiri Digital",
        phone: "6281210002002",
        email: "accounting@karyamandiri.id",
        npwp: "03.456.789.0-022.000",
        address: "Jl. Dago No. 88, Bandung",
        paymentTermDays: 14,
      },
    }),
    prisma.contact.create({
      data: {
        businessId: business.id,
        type: "CUSTOMER",
        name: "dr. Hendra Wijaya",
        companyName: "Klinik Sehat Sentosa",
        phone: "6281210003003",
        email: "keuangan@kliniksentosa.id",
        npwp: "04.567.890.1-033.000",
        address: "Jl. Raya Darmo No. 45, Surabaya",
        paymentTermDays: 7,
      },
    }),
    prisma.contact.create({
      data: {
        businessId: business.id,
        type: "SUPPLIER",
        name: "Andi Pratama",
        companyName: "PT Distribusi Nusantara Jaya",
        phone: "6281320001001",
        email: "sales@distribusinusantara.co.id",
        npwp: "05.678.901.2-044.000",
        address: "Kawasan Industri Jababeka Blok B3, Bekasi",
        paymentTermDays: 30,
      },
    }),
    prisma.contact.create({
      data: {
        businessId: business.id,
        type: "SUPPLIER",
        name: "Rina Kusuma",
        companyName: "PT Cloud & Server Indonesia",
        phone: "6281320002002",
        email: "billing@cloudserver.co.id",
        npwp: "06.789.012.3-055.000",
        address: "Jl. TB Simatupang Kav. 18, Jakarta Selatan",
        paymentTermDays: 14,
      },
    }),
  ]);

  // 3. Produk & Jasa (2 GOODS terlacak stok + 2 SERVICE)
  const [prodRouter, prodCable, srvInstall, srvMaint] = await Promise.all([
    prisma.product.create({
      data: {
        businessId: business.id,
        type: "GOODS",
        sku: "PRD-RTR-01",
        name: "Router Enterprise Mikrotik RB5009",
        description: "Router gigabit & SFP+ untuk kebutuhan kantor dan cabang",
        unit: "unit",
        sellPrice: "4500000.00",
        buyPrice: "3200000.00",
        trackInventory: true,
        currentStock: "0.0000",
        minStock: "3.0000",
        defaultTaxRateId: ppn?.id ?? null,
      },
    }),
    prisma.product.create({
      data: {
        businessId: business.id,
        type: "GOODS",
        sku: "PRD-KBL-02",
        name: "Kabel LAN Cat6 Belden 305m",
        description: "Kabel UTP Cat6 original 1 box (305 meter)",
        unit: "box",
        sellPrice: "2100000.00",
        buyPrice: "1450000.00",
        trackInventory: true,
        currentStock: "0.0000",
        minStock: "4.0000",
        defaultTaxRateId: ppn?.id ?? null,
      },
    }),
    prisma.product.create({
      data: {
        businessId: business.id,
        type: "SERVICE",
        sku: "SRV-NET-01",
        name: "Jasa Instalasi & Konfigurasi Jaringan",
        description: "Pemasangan, konfigurasi firewall, VLAN, dan dokumentasi topologi",
        unit: "paket",
        sellPrice: "3500000.00",
        buyPrice: "0.00",
        trackInventory: false,
        defaultTaxRateId: ppn?.id ?? null,
      },
    }),
    prisma.product.create({
      data: {
        businessId: business.id,
        type: "SERVICE",
        sku: "SRV-MNT-02",
        name: "Maintenance Bulanan IT Support",
        description: "Monitoring jaringan, backup terjadwal, dan dukungan jarak jauh",
        unit: "bulan",
        sellPrice: "2500000.00",
        buyPrice: "0.00",
        trackInventory: false,
        defaultTaxRateId: ppn?.id ?? null,
      },
    }),
  ]);

  // 4. Purchase Order -> RECEIVED (mengisi stok & HPP sebelum invoice penjualan terbit)
  const po = await createPurchaseOrder(ctx, {
    contactId: supDist.id,
    orderDate: daysOffsetISO(-35),
    expectedDate: daysOffsetISO(-32),
    notes: "Restok perangkat jaringan batch Q1",
    items: [
      {
        productId: prodRouter.id,
        itemName: prodRouter.name,
        quantity: "10",
        unit: "unit",
        unitPrice: "3200000.00",
        taxRateId: ppn?.id ?? null,
      },
      {
        productId: prodCable.id,
        itemName: prodCable.name,
        quantity: "15",
        unit: "box",
        unitPrice: "1450000.00",
        taxRateId: ppn?.id ?? null,
      },
    ],
  });

  const receivedPo = await receivePurchaseOrder(ctx, po.id);

  if (receivedPo.expenseId && receivedPo.expense) {
    const halfPoAmount = toMoneyString(
      round2(dec(receivedPo.expense.totalAmount.toString()).div(2))
    );
    await recordPayment(ctx, {
      direction: "OUT",
      contactId: supDist.id,
      financialAccountId: bankWallet.id,
      paymentDate: daysOffsetISO(-20),
      amount: halfPoAmount,
      withholdingTaxAmount: "0.00",
      method: "BANK_TRANSFER",
      referenceNo: "TRF-PO-001",
      notes: "Pembayaran termin 1 PO stok barang",
      allocations: [
        {
          expenseId: receivedPo.expenseId,
          allocatedAmount: halfPoAmount,
        },
      ],
    });
  }

  // 5. Kurs Multi-Currency (USD & SGD -> IDR)
  const rateDate = todayDateOnlyUTC();
  await Promise.all([
    prisma.currencyRate.upsert({
      where: {
        businessId_fromCurrency_toCurrency_effectiveDate: {
          businessId: business.id,
          fromCurrency: "USD",
          toCurrency: "IDR",
          effectiveDate: rateDate,
        },
      },
      update: { rate: "16250.000000" },
      create: {
        businessId: business.id,
        fromCurrency: "USD",
        toCurrency: "IDR",
        rate: "16250.000000",
        effectiveDate: rateDate,
      },
    }),
    prisma.currencyRate.upsert({
      where: {
        businessId_fromCurrency_toCurrency_effectiveDate: {
          businessId: business.id,
          fromCurrency: "SGD",
          toCurrency: "IDR",
          effectiveDate: rateDate,
        },
      },
      update: { rate: "12100.000000" },
      create: {
        businessId: business.id,
        fromCurrency: "SGD",
        toCurrency: "IDR",
        rate: "12100.000000",
        effectiveDate: rateDate,
      },
    }),
  ]);

  // 6. Invoice 1 (PAID + e-Meterai + Surat Jalan Delivered)
  const inv1 = await createInvoice(ctx, {
    docType: "INVOICE",
    contactId: custMaju.id,
    costCenterId: costCenter.id,
    issueDate: daysOffsetISO(-25),
    dueDate: daysOffsetISO(-11),
    discountValue: "0.00",
    shippingAmount: "0.00",
    notes: "Pengadaan & instalasi router kantor pusat",
    terms: "Pembayaran transfer BCA a.n. CV Kasku Niaga Sejahtera",
    items: [
      {
        productId: prodRouter.id,
        itemName: prodRouter.name,
        quantity: "3",
        unit: "unit",
        unitPrice: "4500000.00",
        discountAmount: "0.00",
        taxRateId: ppn?.id ?? null,
      },
      {
        productId: srvInstall.id,
        itemName: srvInstall.name,
        quantity: "1",
        unit: "paket",
        unitPrice: "3500000.00",
        discountAmount: "0.00",
        taxRateId: ppn?.id ?? null,
      },
    ],
    issueImmediately: true,
  });

  await stampInvoiceEmeterai(ctx, inv1.id);

  await recordPayment(ctx, {
    direction: "IN",
    contactId: custMaju.id,
    financialAccountId: bankWallet.id,
    paymentDate: daysOffsetISO(-18),
    amount: inv1.totalAmount.toString(),
    withholdingTaxAmount: "0.00",
    method: "BANK_TRANSFER",
    referenceNo: "BCA-IN-2026001",
    notes: "Pelunasan penuh invoice",
    allocations: [
      {
        invoiceId: inv1.id,
        allocatedAmount: inv1.totalAmount.toString(),
      },
    ],
  });

  const dn = await createDeliveryNote(ctx, {
    invoiceId: inv1.id,
    contactId: custMaju.id,
    deliveryDate: daysOffsetISO(-24),
    driverName: "Dedi Kurniawan",
    vehicleNo: "B 9412 KSK",
    shippingAddress: custMaju.address ?? "",
    notes: "Diterima oleh bagian IT di lantai 10",
    items: [
      {
        productId: prodRouter.id,
        itemName: prodRouter.name,
        quantity: "3",
        unit: "unit",
      },
    ],
  });
  await markDeliveryNoteDelivered(ctx, dn.id);

  // 7. Invoice 2 (PARTIAL)
  const inv2 = await createInvoice(ctx, {
    docType: "INVOICE",
    contactId: custKarya.id,
    issueDate: daysOffsetISO(-14),
    dueDate: daysOffsetISO(14),
    discountValue: "0.00",
    shippingAmount: "150000.00",
    notes: "Pengiriman batch jaringan kantor Bandung",
    items: [
      {
        productId: prodRouter.id,
        itemName: prodRouter.name,
        quantity: "2",
        unit: "unit",
        unitPrice: "4500000.00",
        discountAmount: "0.00",
        taxRateId: ppn?.id ?? null,
      },
      {
        productId: prodCable.id,
        itemName: prodCable.name,
        quantity: "4",
        unit: "box",
        unitPrice: "2100000.00",
        discountAmount: "0.00",
        taxRateId: ppn?.id ?? null,
      },
    ],
    issueImmediately: true,
  });

  const halfInv2 = toMoneyString(round2(dec(inv2.totalAmount.toString()).div(2)));
  await recordPayment(ctx, {
    direction: "IN",
    contactId: custKarya.id,
    financialAccountId: bankWallet.id,
    paymentDate: daysOffsetISO(-7),
    amount: halfInv2,
    withholdingTaxAmount: "0.00",
    method: "BANK_TRANSFER",
    referenceNo: "BCA-IN-2026002",
    notes: "Pembayaran DP 50% invoice",
    allocations: [
      {
        invoiceId: inv2.id,
        allocatedAmount: halfInv2,
      },
    ],
  });

  // 8. Invoice 3 (OVERDUE — SENT)
  const inv3 = await createInvoice(ctx, {
    docType: "INVOICE",
    contactId: custKlinik.id,
    issueDate: daysOffsetISO(-28),
    dueDate: daysOffsetISO(-10),
    discountValue: "0.00",
    shippingAmount: "0.00",
    notes: "Instalasi jaringan klinik cabang Surabaya",
    items: [
      {
        productId: srvInstall.id,
        itemName: srvInstall.name,
        quantity: "2",
        unit: "paket",
        unitPrice: "3500000.00",
        discountAmount: "0.00",
        taxRateId: ppn?.id ?? null,
      },
      {
        productId: prodCable.id,
        itemName: prodCable.name,
        quantity: "2",
        unit: "box",
        unitPrice: "2100000.00",
        discountAmount: "0.00",
        taxRateId: ppn?.id ?? null,
      },
    ],
    issueImmediately: true,
  });

  // 9. Invoice 4 (MULTI-CURRENCY USD — SENT)
  const inv4 = await createInvoice(ctx, {
    docType: "INVOICE",
    contactId: custMaju.id,
    issueDate: daysOffsetISO(-5),
    dueDate: daysOffsetISO(25),
    currency: "USD",
    exchangeRate: "16250.000000",
    discountValue: "0.00",
    shippingAmount: "0.00",
    notes: "Cloud Infrastructure Advisory (USD Billing)",
    items: [
      {
        itemName: "Cloud Architecture Consulting",
        quantity: "1",
        unit: "project",
        unitPrice: "850.00",
        discountAmount: "0.00",
      },
    ],
    issueImmediately: true,
  });

  // 10. Invoice 5 (DRAFT)
  const inv5 = await createInvoice(ctx, {
    docType: "INVOICE",
    contactId: custKarya.id,
    issueDate: daysOffsetISO(0),
    dueDate: daysOffsetISO(14),
    discountValue: "0.00",
    shippingAmount: "0.00",
    notes: "Draft tagihan maintenance bulan berjalan",
    items: [
      {
        productId: srvMaint.id,
        itemName: srvMaint.name,
        quantity: "1",
        unit: "bulan",
        unitPrice: "2500000.00",
        discountAmount: "0.00",
        taxRateId: ppn?.id ?? null,
      },
    ],
    issueImmediately: false,
  });

  // 11. Quotation 1 (SENT)
  const qtn1 = await createInvoice(ctx, {
    docType: "QUOTATION",
    contactId: custKlinik.id,
    issueDate: daysOffsetISO(-2),
    dueDate: daysOffsetISO(12),
    discountValue: "0.00",
    shippingAmount: "0.00",
    notes: "Penawaran upgrade perangkat & maintenance tahunan",
    items: [
      {
        productId: prodRouter.id,
        itemName: prodRouter.name,
        quantity: "2",
        unit: "unit",
        unitPrice: "4500000.00",
        discountAmount: "0.00",
        taxRateId: ppn?.id ?? null,
      },
      {
        productId: srvMaint.id,
        itemName: srvMaint.name,
        quantity: "3",
        unit: "bulan",
        unitPrice: "2500000.00",
        discountAmount: "0.00",
        taxRateId: ppn?.id ?? null,
      },
    ],
    issueImmediately: true,
  });

  // 12. Pengeluaran (2 PAID + 1 UNPAID) & Transfer Kas Internal
  await createExpense(ctx, {
    expenseDate: daysOffsetISO(-15),
    contactId: supCloud.id,
    expenseAccountId: primaryExpenseAcc.id,
    financialAccountId: bankWallet.id,
    costCenterId: costCenter.id,
    taxRateId: ppn?.id ?? null,
    amount: "1850000.00",
    paymentStatus: "PAID",
    description: "Langganan Cloud Server & Domain Bulanan",
  });

  await createExpense(ctx, {
    expenseDate: daysOffsetISO(-8),
    expenseAccountId: secondaryExpenseAcc.id,
    financialAccountId: cashWallet.id,
    amount: "950000.00",
    paymentStatus: "PAID",
    description: "Pembayaran Listrik, Air & Internet Kantor",
  });

  await createExpense(ctx, {
    expenseDate: daysOffsetISO(-3),
    dueDate: daysOffsetISO(7),
    contactId: supCloud.id,
    expenseAccountId: primaryExpenseAcc.id,
    amount: "2500000.00",
    paymentStatus: "UNPAID",
    description: "Tagihan Audit & Konsultasi Pajak Bulanan",
  });

  await createCashTransaction(ctx, {
    txType: "TRANSFER",
    txDate: daysOffsetISO(-12),
    fromFinancialAccountId: bankWallet.id,
    toFinancialAccountId: cashWallet.id,
    amount: "5000000.00",
    description: "Tarik tunai pengisian kas operasional kantor",
  });

  // 13. Jadwal Recurring Invoice
  await createRecurringInvoice(ctx, {
    title: "Retainer IT Support — PT Maju Bersama",
    contactId: custMaju.id,
    costCenterId: costCenter.id,
    frequency: "MONTHLY",
    nextRunDate: daysOffsetISO(15),
    autoIssue: true,
    paymentTermDays: 14,
    discountValue: "0.00",
    shippingAmount: "0.00",
    notes: "Tagihan otomatis bulanan layanan IT support",
    items: [
      {
        productId: srvMaint.id,
        itemName: srvMaint.name,
        quantity: "1",
        unit: "bulan",
        unitPrice: "2500000.00",
        discountAmount: "0.00",
        taxRateId: ppn?.id ?? null,
      },
    ],
  });

  console.log("========================================");
  console.log("Seeding data demo Kasku berhasil!");
  console.log("----------------------------------------");
  console.log(`Bisnis      : ${business.name} (${business.businessType})`);
  console.log(`Login Email : ${owner.email}`);
  console.log(`Cost Center : ${costCenter.code} — ${costCenter.name}`);
  console.log(`Kontak      : 3 Pelanggan, 2 Supplier`);
  console.log(`Produk/Jasa : 2 Barang terlacak stok, 2 Jasa`);
  console.log(`Pembelian   : ${po.poNo} (RECEIVED, bayar termin 50%)`);
  console.log(`Surat Jalan : ${dn.deliveryNo} (DELIVERED)`);
  console.log(
    `Invoice     : ${inv1.invoiceNo} (PAID + e-Meterai), ${inv2.invoiceNo} (PARTIAL), ${inv3.invoiceNo} (OVERDUE), ${inv4.invoiceNo} (USD), ${inv5.invoiceNo} (DRAFT)`
  );
  console.log(`Quotation   : ${qtn1.invoiceNo} (SENT)`);
  console.log(`Biaya & Kas : 2 Biaya Lunas, 1 Utang Biaya, 1 Transfer Internal`);
  console.log(`Recurring   : 1 jadwal bulanan aktif`);
  console.log(`Kurs        : USD/IDR 16.250 | SGD/IDR 12.100`);
  console.log("========================================");
}

main()
  .catch((err) => {
    console.error("Demo seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
