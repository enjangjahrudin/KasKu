import { prisma } from "../../db";
import { parseDateOnly } from "../../lib/dates";
import { addMoney, dec, subMoney, toMoneyString } from "../../lib/money";

export interface ReportFilter {
  from: string;
  to: string;
  costCenterId?: string | null;
}

export async function getProfitAndLoss(
  businessId: string,
  filter: ReportFilter
) {
  const fromDate = parseDateOnly(filter.from);
  const toDate = parseDateOnly(filter.to);

  const accounts = await prisma.account.findMany({
    where: {
      businessId,
      category: { in: ["REVENUE", "COGS", "EXPENSE"] },
    },
    orderBy: { code: "asc" },
  });

  const lineSums = await prisma.journalLine.groupBy({
    by: ["accountId"],
    where: {
      businessId,
      account: { category: { in: ["REVENUE", "COGS", "EXPENSE"] } },
      journalEntry: {
        status: "POSTED",
        entryDate: { gte: fromDate, lte: toDate },
        ...(filter.costCenterId ? { costCenterId: filter.costCenterId } : {}),
      },
    },
    _sum: { debit: true, credit: true },
  });

  const sumMap = new Map(lineSums.map((r) => [r.accountId, r._sum]));

  const revenueItems: Array<{ code: string; name: string; amount: string }> = [];
  const cogsItems: Array<{ code: string; name: string; amount: string }> = [];
  const expenseItems: Array<{ code: string; name: string; amount: string }> = [];

  for (const acc of accounts) {
    const s = sumMap.get(acc.id);
    if (!s) continue;
    const debit = s.debit?.toString() ?? "0";
    const credit = s.credit?.toString() ?? "0";

    if (acc.category === "REVENUE") {
      // Normal balance CREDIT; kontra-pendapatan (Diskon) bernilai negatif
      const val = subMoney(credit, debit);
      if (!val.isZero()) {
        revenueItems.push({ code: acc.code, name: acc.name, amount: toMoneyString(val) });
      }
    } else if (acc.category === "COGS") {
      const val = subMoney(debit, credit);
      if (!val.isZero()) {
        cogsItems.push({ code: acc.code, name: acc.name, amount: toMoneyString(val) });
      }
    } else {
      const val = subMoney(debit, credit);
      if (!val.isZero()) {
        expenseItems.push({ code: acc.code, name: acc.name, amount: toMoneyString(val) });
      }
    }
  }

  const totalRevenue = addMoney(...revenueItems.map((i) => i.amount));
  const totalCogs = addMoney(...cogsItems.map((i) => i.amount));
  const grossProfit = subMoney(totalRevenue, totalCogs);
  const totalExpenses = addMoney(...expenseItems.map((i) => i.amount));
  const netProfit = subMoney(grossProfit, totalExpenses);

  return {
    period: { from: filter.from, to: filter.to },
    revenue: revenueItems,
    cogs: cogsItems,
    expenses: expenseItems,
    summary: {
      totalRevenue: toMoneyString(totalRevenue),
      totalCogs: toMoneyString(totalCogs),
      grossProfit: toMoneyString(grossProfit),
      totalExpenses: toMoneyString(totalExpenses),
      netProfit: toMoneyString(netProfit),
    },
  };
}

export async function getCashFlow(
  businessId: string,
  filter: { from: string; to: string }
) {
  const fromDate = parseDateOnly(filter.from);
  const toDate = parseDateOnly(filter.to);

  const wallets = await prisma.financialAccount.findMany({
    where: { businessId },
    select: { accountId: true, name: true },
  });
  const cashAccountIds = wallets.map((w) => w.accountId);
  const cashSet = new Set(cashAccountIds);

  if (cashAccountIds.length === 0) {
    return {
      period: filter,
      openingCash: "0.00",
      inflows: [],
      outflows: [],
      totalInflow: "0.00",
      totalOutflow: "0.00",
      netCashFlow: "0.00",
      closingCash: "0.00",
    };
  }

  // Saldo kas sebelum periode
  const openingAgg = await prisma.journalLine.aggregate({
    where: {
      businessId,
      accountId: { in: cashAccountIds },
      journalEntry: {
        status: "POSTED",
        entryDate: { lt: fromDate },
      },
    },
    _sum: { debit: true, credit: true },
  });
  const openingCash = subMoney(
    openingAgg._sum.debit ?? 0,
    openingAgg._sum.credit ?? 0
  );

  // Ambil jurnal yang menyentuh kas pada periode tersebut (kecuali transfer internal)
  const entries = await prisma.journalEntry.findMany({
    where: {
      businessId,
      status: "POSTED",
      entryDate: { gte: fromDate, lte: toDate },
      lines: { some: { accountId: { in: cashAccountIds } } },
    },
    include: {
      lines: {
        include: { account: { select: { id: true, code: true, name: true, category: true } } },
      },
    },
  });

  const inflowByLabel = new Map<string, ReturnType<typeof dec>>();
  const outflowByLabel = new Map<string, ReturnType<typeof dec>>();

  for (const entry of entries) {
    let netCash = dec(0);
    const nonCashAccounts: Array<{ name: string; amount: ReturnType<typeof dec> }> = [];

    for (const line of entry.lines) {
      if (cashSet.has(line.accountId)) {
        netCash = addMoney(netCash, subMoney(line.debit.toString(), line.credit.toString()));
      } else {
        const mag = addMoney(line.debit.toString(), line.credit.toString());
        nonCashAccounts.push({ name: line.account.name, amount: mag });
      }
    }

    // Transfer antar akun kas/bank menghasilkan netCash == 0
    if (netCash.isZero()) continue;

    const primaryLabel =
      nonCashAccounts.sort((a, b) => b.amount.comparedTo(a.amount))[0]?.name ||
      entry.referenceType;

    if (netCash.greaterThan(0)) {
      const prev = inflowByLabel.get(primaryLabel) ?? dec(0);
      inflowByLabel.set(primaryLabel, addMoney(prev, netCash));
    } else {
      const absOut = netCash.abs();
      const prev = outflowByLabel.get(primaryLabel) ?? dec(0);
      outflowByLabel.set(primaryLabel, addMoney(prev, absOut));
    }
  }

  const inflows = Array.from(inflowByLabel.entries())
    .map(([label, amount]) => ({ label, amount: toMoneyString(amount) }))
    .sort((a, b) => Number(b.amount) - Number(a.amount));
  const outflows = Array.from(outflowByLabel.entries())
    .map(([label, amount]) => ({ label, amount: toMoneyString(amount) }))
    .sort((a, b) => Number(b.amount) - Number(a.amount));

  const totalInflow = addMoney(...inflows.map((i) => i.amount));
  const totalOutflow = addMoney(...outflows.map((o) => o.amount));
  const netCashFlow = subMoney(totalInflow, totalOutflow);
  const closingCash = addMoney(openingCash, netCashFlow);

  return {
    period: filter,
    openingCash: toMoneyString(openingCash),
    inflows,
    outflows,
    totalInflow: toMoneyString(totalInflow),
    totalOutflow: toMoneyString(totalOutflow),
    netCashFlow: toMoneyString(netCashFlow),
    closingCash: toMoneyString(closingCash),
  };
}

interface AgingBucket {
  current: string;
  days1to30: string;
  days31to60: string;
  days61to90: string;
  over90: string;
  total: string;
}

function classifyBucket(daysOverdue: number): keyof Omit<AgingBucket, "total"> {
  if (daysOverdue <= 0) return "current";
  if (daysOverdue <= 30) return "days1to30";
  if (daysOverdue <= 60) return "days31to60";
  if (daysOverdue <= 90) return "days61to90";
  return "over90";
}

export async function getAgingReport(businessId: string, asOfStr: string) {
  const asOf = parseDateOnly(asOfStr);
  const msPerDay = 24 * 60 * 60 * 1000;

  const [unpaidInvoices, unpaidExpenses] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        businessId,
        docType: "INVOICE",
        status: { in: ["SENT", "PARTIAL"] },
      },
      include: { contact: { select: { name: true, companyName: true } } },
      orderBy: { dueDate: "asc" },
    }),
    prisma.expense.findMany({
      where: {
        businessId,
        paymentStatus: { in: ["UNPAID", "PARTIAL"] },
      },
      include: { contact: { select: { name: true, companyName: true } } },
      orderBy: { dueDate: "asc" },
    }),
  ]);

  const makeEmpty = () => ({
    current: dec(0),
    days1to30: dec(0),
    days31to60: dec(0),
    days61to90: dec(0),
    over90: dec(0),
  });

  const arSums = makeEmpty();
  const apSums = makeEmpty();

  const receivables = unpaidInvoices.map((inv) => {
    const dueMs = new Date(inv.dueDate).getTime();
    const daysOverdue = Math.floor((asOf.getTime() - dueMs) / msPerDay);
    const bucket = classifyBucket(daysOverdue);
    const amount = toMoneyString(inv.balanceDue.toString());
    arSums[bucket] = addMoney(arSums[bucket], amount);
    return {
      id: inv.id,
      docNo: inv.invoiceNo,
      contactName: inv.contact.companyName || inv.contact.name,
      dueDate: inv.dueDate.toISOString().slice(0, 10),
      daysOverdue: Math.max(0, daysOverdue),
      bucket,
      balanceDue: amount,
    };
  });

  const payables = unpaidExpenses.map((exp) => {
    const refDate = exp.dueDate ? new Date(exp.dueDate) : new Date(exp.expenseDate);
    const daysOverdue = Math.floor((asOf.getTime() - refDate.getTime()) / msPerDay);
    const bucket = classifyBucket(daysOverdue);
    const amount = toMoneyString(exp.balanceDue.toString());
    apSums[bucket] = addMoney(apSums[bucket], amount);
    return {
      id: exp.id,
      docNo: exp.expenseNo,
      contactName: exp.contact?.companyName || exp.contact?.name || exp.description,
      dueDate: refDate.toISOString().slice(0, 10),
      daysOverdue: Math.max(0, daysOverdue),
      bucket,
      balanceDue: amount,
    };
  });

  const finalize = (s: ReturnType<typeof makeEmpty>): AgingBucket => ({
    current: toMoneyString(s.current),
    days1to30: toMoneyString(s.days1to30),
    days31to60: toMoneyString(s.days31to60),
    days61to90: toMoneyString(s.days61to90),
    over90: toMoneyString(s.over90),
    total: toMoneyString(
      addMoney(s.current, s.days1to30, s.days31to60, s.days61to90, s.over90)
    ),
  });

  return {
    asOf: asOfStr,
    receivablesSummary: finalize(arSums),
    payablesSummary: finalize(apSums),
    receivables,
    payables,
  };
}

export async function getDashboardSixMonthCashflow(businessId: string) {
  const wallets = await prisma.financialAccount.findMany({
    where: { businessId },
    select: { accountId: true },
  });
  const cashIds = wallets.map((w) => w.accountId);
  const now = new Date();
  const months: Array<{ key: string; label: string; start: Date; end: Date }> = [];

  for (let i = 5; i >= 0; i--) {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 0));
    const key = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}`;
    const label = start.toLocaleDateString("id-ID", { month: "short", timeZone: "UTC" });
    months.push({ key, label, start, end });
  }

  if (cashIds.length === 0) {
    return months.map((m) => ({ month: m.label, key: m.key, inflow: 0, outflow: 0 }));
  }

  const lines = await prisma.journalLine.findMany({
    where: {
      businessId,
      accountId: { in: cashIds },
      journalEntry: {
        status: "POSTED",
        referenceType: { notIn: ["OPENING_BALANCE"] },
        entryDate: { gte: months[0].start, lte: months[5].end },
      },
    },
    select: {
      debit: true,
      credit: true,
      journalEntry: { select: { entryDate: true, referenceType: true } },
    },
  });

  const buckets = new Map<string, { inflow: ReturnType<typeof dec>; outflow: ReturnType<typeof dec> }>();
  for (const m of months) {
    buckets.set(m.key, { inflow: dec(0), outflow: dec(0) });
  }

  for (const ln of lines) {
    const dt = ln.journalEntry.entryDate;
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
    const b = buckets.get(key);
    if (!b) continue;
    b.inflow = addMoney(b.inflow, ln.debit.toString());
    b.outflow = addMoney(b.outflow, ln.credit.toString());
  }

  return months.map((m) => {
    const b = buckets.get(m.key)!;
    return {
      key: m.key,
      month: m.label,
      inflow: Number(toMoneyString(b.inflow)),
      outflow: Number(toMoneyString(b.outflow)),
    };
  });
}

// =============================================================================
// PHASE 2A: NERACA (BALANCE SHEET), NERACA SALDO & BUKU BESAR
// =============================================================================

export async function getBalanceSheet(businessId: string, asOfStr: string) {
  const asOf = parseDateOnly(asOfStr);

  const [accounts, sums] = await Promise.all([
    prisma.account.findMany({
      where: { businessId },
      orderBy: { code: "asc" },
    }),
    prisma.journalLine.groupBy({
      by: ["accountId"],
      where: {
        businessId,
        journalEntry: {
          status: "POSTED",
          entryDate: { lte: asOf },
        },
      },
      _sum: { debit: true, credit: true },
    }),
  ]);

  const sumMap = new Map(sums.map((r) => [r.accountId, r._sum]));

  const assets: Array<{ code: string; name: string; amount: string }> = [];
  const liabilities: Array<{ code: string; name: string; amount: string }> = [];
  const equity: Array<{ code: string; name: string; amount: string }> = [];

  let currentEarnings = dec(0);

  for (const acc of accounts) {
    const s = sumMap.get(acc.id);
    if (!s) continue;
    const debit = s.debit?.toString() ?? "0";
    const credit = s.credit?.toString() ?? "0";

    if (acc.category === "ASSET") {
      const val = subMoney(debit, credit);
      if (!val.isZero()) {
        assets.push({ code: acc.code, name: acc.name, amount: toMoneyString(val) });
      }
    } else if (acc.category === "LIABILITY") {
      const val = subMoney(credit, debit);
      if (!val.isZero()) {
        liabilities.push({ code: acc.code, name: acc.name, amount: toMoneyString(val) });
      }
    } else if (acc.category === "EQUITY") {
      const val = subMoney(credit, debit);
      if (!val.isZero()) {
        equity.push({ code: acc.code, name: acc.name, amount: toMoneyString(val) });
      }
    } else if (acc.category === "REVENUE") {
      currentEarnings = addMoney(currentEarnings, subMoney(credit, debit));
    } else {
      // COGS & EXPENSE mengurangi laba berjalan
      currentEarnings = subMoney(currentEarnings, subMoney(debit, credit));
    }
  }

  if (!currentEarnings.isZero()) {
    equity.push({
      code: "3999",
      name: "Laba (Rugi) Periode Berjalan",
      amount: toMoneyString(currentEarnings),
    });
  }

  const totalAssets = addMoney(...assets.map((i) => i.amount));
  const totalLiabilities = addMoney(...liabilities.map((i) => i.amount));
  const totalEquity = addMoney(...equity.map((i) => i.amount));
  const totalLiabilitiesAndEquity = addMoney(totalLiabilities, totalEquity);

  return {
    asOf: asOfStr,
    assets,
    liabilities,
    equity,
    summary: {
      totalAssets: toMoneyString(totalAssets),
      totalLiabilities: toMoneyString(totalLiabilities),
      totalEquity: toMoneyString(totalEquity),
      totalLiabilitiesAndEquity: toMoneyString(totalLiabilitiesAndEquity),
      currentEarnings: toMoneyString(currentEarnings),
      isBalanced: totalAssets.equals(totalLiabilitiesAndEquity),
    },
  };
}

export async function getTrialBalance(
  businessId: string,
  filter: { from: string; to: string }
) {
  const fromDate = parseDateOnly(filter.from);
  const toDate = parseDateOnly(filter.to);

  const [accounts, openingSums, periodSums] = await Promise.all([
    prisma.account.findMany({
      where: { businessId },
      orderBy: { code: "asc" },
    }),
    prisma.journalLine.groupBy({
      by: ["accountId"],
      where: {
        businessId,
        journalEntry: { status: "POSTED", entryDate: { lt: fromDate } },
      },
      _sum: { debit: true, credit: true },
    }),
    prisma.journalLine.groupBy({
      by: ["accountId"],
      where: {
        businessId,
        journalEntry: {
          status: "POSTED",
          entryDate: { gte: fromDate, lte: toDate },
        },
      },
      _sum: { debit: true, credit: true },
    }),
  ]);

  const openMap = new Map(openingSums.map((r) => [r.accountId, r._sum]));
  const periodMap = new Map(periodSums.map((r) => [r.accountId, r._sum]));

  const rows: Array<{
    code: string;
    name: string;
    category: string;
    openingDebit: string;
    openingCredit: string;
    periodDebit: string;
    periodCredit: string;
    endingDebit: string;
    endingCredit: string;
  }> = [];

  let sumPeriodDebit = dec(0);
  let sumPeriodCredit = dec(0);
  let sumEndingDebit = dec(0);
  let sumEndingCredit = dec(0);

  for (const acc of accounts) {
    const o = openMap.get(acc.id);
    const p = periodMap.get(acc.id);
    if (!o && !p) continue;

    const openNet = subMoney(o?.debit?.toString() ?? "0", o?.credit?.toString() ?? "0");
    const openingDebit = openNet.greaterThan(0) ? openNet : dec(0);
    const openingCredit = openNet.isNegative() ? openNet.abs() : dec(0);

    const periodDebit = dec(p?.debit?.toString() ?? "0");
    const periodCredit = dec(p?.credit?.toString() ?? "0");

    const endNet = subMoney(
      addMoney(openNet, periodDebit),
      periodCredit
    );
    const endingDebit = endNet.greaterThan(0) ? endNet : dec(0);
    const endingCredit = endNet.isNegative() ? endNet.abs() : dec(0);

    if (
      openingDebit.isZero() &&
      openingCredit.isZero() &&
      periodDebit.isZero() &&
      periodCredit.isZero() &&
      endingDebit.isZero() &&
      endingCredit.isZero()
    ) {
      continue;
    }

    sumPeriodDebit = addMoney(sumPeriodDebit, periodDebit);
    sumPeriodCredit = addMoney(sumPeriodCredit, periodCredit);
    sumEndingDebit = addMoney(sumEndingDebit, endingDebit);
    sumEndingCredit = addMoney(sumEndingCredit, endingCredit);

    rows.push({
      code: acc.code,
      name: acc.name,
      category: acc.category,
      openingDebit: toMoneyString(openingDebit),
      openingCredit: toMoneyString(openingCredit),
      periodDebit: toMoneyString(periodDebit),
      periodCredit: toMoneyString(periodCredit),
      endingDebit: toMoneyString(endingDebit),
      endingCredit: toMoneyString(endingCredit),
    });
  }

  return {
    period: filter,
    rows,
    totals: {
      periodDebit: toMoneyString(sumPeriodDebit),
      periodCredit: toMoneyString(sumPeriodCredit),
      endingDebit: toMoneyString(sumEndingDebit),
      endingCredit: toMoneyString(sumEndingCredit),
      isBalanced:
        sumPeriodDebit.equals(sumPeriodCredit) &&
        sumEndingDebit.equals(sumEndingCredit),
    },
  };
}

export async function getGeneralLedger(
  businessId: string,
  filter: { accountId: string; from: string; to: string }
) {
  const fromDate = parseDateOnly(filter.from);
  const toDate = parseDateOnly(filter.to);

  const account = await prisma.account.findFirst({
    where: { id: filter.accountId, businessId },
    select: { id: true, code: true, name: true, category: true, normalBalance: true },
  });

  if (!account) {
    return null;
  }

  const [openingAgg, lines] = await Promise.all([
    prisma.journalLine.aggregate({
      where: {
        businessId,
        accountId: account.id,
        journalEntry: { status: "POSTED", entryDate: { lt: fromDate } },
      },
      _sum: { debit: true, credit: true },
    }),
    prisma.journalLine.findMany({
      where: {
        businessId,
        accountId: account.id,
        journalEntry: {
          status: "POSTED",
          entryDate: { gte: fromDate, lte: toDate },
        },
      },
      include: {
        journalEntry: {
          select: {
            id: true,
            entryNo: true,
            entryDate: true,
            referenceType: true,
            memo: true,
          },
        },
      },
      orderBy: [
        { journalEntry: { entryDate: "asc" } },
        { journalEntry: { createdAt: "asc" } },
      ],
    }),
  ]);

  const computeDelta = (debitStr: string, creditStr: string) =>
    account.normalBalance === "DEBIT"
      ? subMoney(debitStr, creditStr)
      : subMoney(creditStr, debitStr);

  const openingBalance = computeDelta(
    openingAgg._sum.debit?.toString() ?? "0",
    openingAgg._sum.credit?.toString() ?? "0"
  );

  let running = openingBalance;
  const entries = lines.map((ln) => {
    const dStr = toMoneyString(ln.debit.toString());
    const cStr = toMoneyString(ln.credit.toString());
    running = addMoney(running, computeDelta(dStr, cStr));
    return {
      id: ln.id,
      entryDate: ln.journalEntry.entryDate.toISOString().slice(0, 10),
      entryNo: ln.journalEntry.entryNo,
      referenceType: ln.journalEntry.referenceType,
      description: ln.description || ln.journalEntry.memo || "-",
      debit: dStr,
      credit: cStr,
      balance: toMoneyString(running),
    };
  });

  return {
    account,
    period: { from: filter.from, to: filter.to },
    openingBalance: toMoneyString(openingBalance),
    closingBalance: toMoneyString(running),
    entries,
  };
}

// =============================================================================
// PHASE 3: REKAP PAJAK & EKSPOR E-FAKTUR CSV (DJP-COMPATIBLE)
// =============================================================================

export interface EfakturExportItem {
  invoiceNo: string;
  issueDate: string;
  customerName: string;
  customerNpwp?: string | null;
  dpp: string;
  ppn: string;
  items: Array<{ itemName: string; unitPrice: string; quantity: string; lineTotal: string; taxAmount: string }>;
}

/**
 * Pure helper menghasilkan format CSV e-Faktur DJP (baris header FK + baris detail OF).
 */
export function buildEfakturCsv(items: EfakturExportItem[]): string {
  const headerFK =
    "FK,KD_JENIS_TRANSAKSI,FG_PENGGANTI,NOMOR_FAKTUR,MASA_PAJAK,TAHUN_PAJAK,TANGGAL_FAKTUR,NPWP,NAMA,ALAMAT_LENGKAP,JUMLAH_DPP,JUMLAH_PPN,JUMLAH_PPNBM,ID_KETERANGAN_TAMBAHAN,FG_UANG_MUKA,UANG_MUKA_DPP,UANG_MUKA_PPN,UANG_MUKA_PPNBM,REFERENSI";
  const lines: string[] = [headerFK];

  for (const inv of items) {
    const [yyyy, mm, dd] = inv.issueDate.split("-");
    const npwp = (inv.customerNpwp || "000000000000000").replace(/\D/g, "").padEnd(15, "0").slice(0, 15);
    const dppInt = Math.round(Number(inv.dpp));
    const ppnInt = Math.round(Number(inv.ppn));
    const esc = (s: string) => `"${s.replaceAll('"', '""')}"`;

    lines.push(
      [
        "FK",
        "01",
        "0",
        inv.invoiceNo.replace(/\D/g, "").padStart(13, "0").slice(-13),
        Number(mm),
        Number(yyyy),
        `${dd}/${mm}/${yyyy}`,
        npwp,
        esc(inv.customerName),
        esc("-"),
        dppInt,
        ppnInt,
        0,
        "",
        0,
        0,
        0,
        0,
        esc(inv.invoiceNo),
      ].join(",")
    );

    for (const it of inv.items) {
      lines.push(
        [
          "OF",
          esc(it.itemName),
          esc(it.itemName),
          Math.round(Number(it.unitPrice)),
          Number(it.quantity),
          Math.round(Number(it.lineTotal)),
          0,
          Math.round(Number(it.lineTotal)),
          Math.round(Number(it.taxAmount)),
          0,
          0,
        ].join(",")
      );
    }
  }

  return "\uFEFF" + lines.join("\r\n");
}

export async function getTaxSummary(
  businessId: string,
  filter: { from: string; to: string }
) {
  const fromDate = parseDateOnly(filter.from);
  const toDate = parseDateOnly(filter.to);

  const [taxInvoices, taxExpenses, whtPayments] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        businessId,
        docType: "INVOICE",
        status: { in: ["SENT", "PARTIAL", "PAID"] },
        issueDate: { gte: fromDate, lte: toDate },
        taxAmount: { gt: 0 },
      },
      include: {
        contact: { select: { name: true, companyName: true, npwp: true } },
        items: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: { issueDate: "asc" },
    }),
    prisma.expense.findMany({
      where: {
        businessId,
        paymentStatus: { not: "VOID" },
        expenseDate: { gte: fromDate, lte: toDate },
        taxAmount: { gt: 0 },
      },
      include: { contact: { select: { name: true, companyName: true, npwp: true } } },
      orderBy: { expenseDate: "asc" },
    }),
    prisma.payment.findMany({
      where: {
        businessId,
        direction: "IN",
        status: "POSTED",
        paymentDate: { gte: fromDate, lte: toDate },
        withholdingTaxAmount: { gt: 0 },
      },
      include: { contact: { select: { name: true, companyName: true } } },
      orderBy: { paymentDate: "asc" },
    }),
  ]);

  const outputVat = taxInvoices.map((inv) => {
    const dpp = subMoney(inv.subtotal.toString(), inv.discountAmount.toString());
    return {
      id: inv.id,
      invoiceNo: inv.invoiceNo,
      issueDate: inv.issueDate.toISOString().slice(0, 10),
      customerName: inv.contact.companyName || inv.contact.name,
      customerNpwp: inv.contact.npwp,
      dpp: toMoneyString(dpp),
      ppn: toMoneyString(inv.taxAmount.toString()),
      items: inv.items.map((it) => ({
        itemName: it.itemName,
        unitPrice: it.unitPrice.toString(),
        quantity: it.quantity.toString(),
        lineTotal: it.lineTotal.toString(),
        taxAmount: it.taxAmount.toString(),
      })),
    };
  });

  const inputVat = taxExpenses.map((exp) => ({
    id: exp.id,
    expenseNo: exp.expenseNo,
    expenseDate: exp.expenseDate.toISOString().slice(0, 10),
    supplierName: exp.contact?.companyName || exp.contact?.name || exp.description,
    dpp: toMoneyString(exp.amount.toString()),
    ppn: toMoneyString(exp.taxAmount.toString()),
  }));

  const pph23 = whtPayments.map((p) => ({
    id: p.id,
    paymentNo: p.paymentNo,
    paymentDate: p.paymentDate.toISOString().slice(0, 10),
    customerName: p.contact?.companyName || p.contact?.name || "-",
    withholdingAmount: toMoneyString(p.withholdingTaxAmount.toString()),
  }));

  const totalOutputVat = addMoney(...outputVat.map((o) => o.ppn));
  const totalInputVat = addMoney(...inputVat.map((i) => i.ppn));
  const netVat = subMoney(totalOutputVat, totalInputVat);
  const totalPph23 = addMoney(...pph23.map((w) => w.withholdingAmount));

  return {
    period: filter,
    outputVat,
    inputVat,
    pph23,
    summary: {
      totalOutputVat: toMoneyString(totalOutputVat),
      totalInputVat: toMoneyString(totalInputVat),
      netVat: toMoneyString(netVat),
      vatStatus: netVat.greaterThan(0)
        ? "KURANG_BAYAR"
        : netVat.isNegative()
          ? "LEBIH_BAYAR"
          : "NIHIL",
      totalPph23: toMoneyString(totalPph23),
    },
  };
}
