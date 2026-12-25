import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  Building,
  FileText,
  MessageCircle,
  Plus,
  Receipt,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { CashflowChart } from "@/components/dashboard/CashflowChart";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { formatCurrency } from "@/lib/utils";
import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { formatDateID } from "@/server/lib/dates";
import { addMoney, subMoney, toMoneyString } from "@/server/lib/money";
import { getDashboardSixMonthCashflow } from "@/server/modules/reports/service";
import { normalizeIndoPhone } from "@/shared/schemas/master";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { business } = await requireBusinessContext();
  const today = new Date();
  const todayDateOnly = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );

  const [
    financialAccounts,
    cashJournalSums,
    unpaidInvoices,
    unpaidExpenses,
    recentJournals,
    sixMonthFlow,
  ] = await Promise.all([
    prisma.financialAccount.findMany({
      where: { businessId: business.id, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.journalLine.groupBy({
      by: ["accountId"],
      where: {
        businessId: business.id,
        journalEntry: { status: "POSTED" },
      },
      _sum: { debit: true, credit: true },
    }),
    prisma.invoice.findMany({
      where: {
        businessId: business.id,
        docType: "INVOICE",
        status: { in: ["SENT", "PARTIAL"] },
      },
      include: { contact: { select: { name: true, companyName: true, phone: true } } },
      orderBy: { dueDate: "asc" },
    }),
    prisma.expense.findMany({
      where: {
        businessId: business.id,
        paymentStatus: { in: ["UNPAID", "PARTIAL"] },
      },
      select: { id: true, expenseNo: true, description: true, dueDate: true, balanceDue: true },
      orderBy: { dueDate: "asc" },
    }),
    prisma.journalEntry.findMany({
      where: { businessId: business.id, status: "POSTED" },
      orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
      take: 6,
    }),
    getDashboardSixMonthCashflow(business.id),
  ]);

  const balanceByAccountId = new Map<string, string>();
  for (const row of cashJournalSums) {
    const net = subMoney(row._sum.debit ?? 0, row._sum.credit ?? 0);
    balanceByAccountId.set(row.accountId, toMoneyString(net));
  }

  const walletCards = financialAccounts.map((fa) => ({
    ...fa,
    currentBalance: balanceByAccountId.get(fa.accountId) ?? "0.00",
  }));

  const totalCash = toMoneyString(
    addMoney(...walletCards.map((w) => w.currentBalance))
  );
  const totalReceivables = toMoneyString(
    addMoney(...unpaidInvoices.map((inv) => inv.balanceDue.toString()))
  );
  const overdueInvoices = unpaidInvoices.filter(
    (inv) => new Date(inv.dueDate) < todayDateOnly
  );
  const totalPayables = toMoneyString(
    addMoney(...unpaidExpenses.map((exp) => exp.balanceDue.toString()))
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Ringkasan Keuangan
          </h1>
          <p className="text-sm text-slate-500">
            Pantau saldo kas, arus kas, piutang jatuh tempo, dan jurnal {business.name}.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Link href="/expenses?action=new" className="w-full sm:w-auto">
            <Button variant="outline" size="md" className="w-full sm:w-auto">
              <Receipt className="h-4 w-4" />
              Catat Biaya
            </Button>
          </Link>
          <Link href="/invoices/new" className="w-full sm:w-auto">
            <Button size="md" className="w-full sm:w-auto">
              <Plus className="h-4 w-4" />
              Buat Invoice
            </Button>
          </Link>
        </div>
      </div>

      {/* Summary Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="border-teal-200/80 bg-gradient-to-br from-teal-700 to-teal-800 text-white">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-100">
                Total Saldo Kas &amp; Bank
              </p>
              <Wallet className="h-5 w-5 text-teal-200" />
            </div>
            <p className="mt-3 truncate text-xl font-bold leading-tight tabular-nums sm:text-2xl">
              {formatCurrency(totalCash)}
            </p>
            <p className="mt-1 text-xs text-teal-100/90">
              {walletCards.length} akun kas/bank aktif
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Piutang Belum Lunas
              </p>
              <FileText className="h-5 w-5 shrink-0 text-amber-600" />
            </div>
            <p className="mt-3 truncate text-xl font-bold leading-tight tabular-nums text-slate-900 sm:text-2xl">
              {formatCurrency(totalReceivables)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {overdueInvoices.length > 0 ? (
                <span className="font-semibold text-rose-600">
                  {overdueInvoices.length} invoice lewat jatuh tempo
                </span>
              ) : (
                `${unpaidInvoices.length} invoice berjalan`
              )}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Utang Biaya
              </p>
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-500" />
            </div>
            <p className="mt-3 truncate text-xl font-bold leading-tight tabular-nums text-slate-900 sm:text-2xl">
              {formatCurrency(totalPayables)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {unpaidExpenses.length} tagihan belum dibayar
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Mode Pembukuan
              </p>
              <TrendingUp className="h-5 w-5 text-teal-600" />
            </div>
            <p className="mt-3 text-lg font-bold text-slate-900">
              Double-Entry Aktif
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Preset <span className="font-semibold">{business.businessType}</span> · {business.currency}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Cashflow Chart & Action Needed */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Arus Kas 6 Bulan Terakhir</CardTitle>
            <Link
              href="/reports"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
            >
              Detail
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            <CashflowChart data={sixMonthFlow} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Perlu Tindakan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {overdueInvoices.length === 0 && unpaidExpenses.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/70 px-4 py-8 text-center text-xs text-emerald-800">
                Semua tagihan terkendali. Tidak ada invoice jatuh tempo saat ini.
              </div>
            ) : (
              <>
                {overdueInvoices.slice(0, 3).map((inv) => {
                  const phone = normalizeIndoPhone(inv.contact.phone);
                  const waText = `Halo, pengingat tagihan ${inv.invoiceNo} dari ${business.name} sejumlah ${formatCurrency(inv.balanceDue.toString())} telah melewati jatuh tempo (${formatDateID(inv.dueDate)}). Terima kasih.`;
                  const waUrl = `${phone ? `https://wa.me/${phone}` : "https://wa.me/"}?text=${encodeURIComponent(waText)}`;
                  return (
                    <div
                      key={inv.id}
                      className="rounded-xl border border-rose-100 bg-rose-50/50 p-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/invoices/${inv.id}`}
                            className="font-bold text-slate-900 hover:underline"
                          >
                            {inv.invoiceNo}
                          </Link>
                          <p className="truncate text-slate-600">
                            {inv.contact.companyName || inv.contact.name}
                          </p>
                        </div>
                        <span className="shrink-0 whitespace-nowrap font-bold tabular-nums text-rose-700">
                          {formatCurrency(inv.balanceDue.toString())}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-[11px] font-medium text-rose-600">
                          Tempo: {formatDateID(inv.dueDate)}
                        </span>
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Reminder WA
                        </a>
                      </div>
                    </div>
                  );
                })}
                {unpaidExpenses.slice(0, 2).map((exp) => (
                  <Link
                    key={exp.id}
                    href="/expenses"
                    className="block rounded-xl border border-amber-100 bg-amber-50/60 p-3 text-xs hover:bg-amber-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate font-semibold text-slate-900">
                        {exp.description}
                      </span>
                      <span className="shrink-0 whitespace-nowrap font-bold tabular-nums text-amber-800">
                        {formatCurrency(exp.balanceDue.toString())}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-amber-700">
                      Utang biaya {exp.expenseNo}
                    </p>
                  </Link>
                ))}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Wallets & Recent Journal Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Akun Kas &amp; Bank</CardTitle>
            <Link
              href="/cashbook"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
            >
              Kelola
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {walletCards.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-teal-700 shadow-xs">
                    {w.walletType === "BANK" ? (
                      <Building className="h-4.5 w-4.5" />
                    ) : (
                      <Wallet className="h-4.5 w-4.5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {w.name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {w.accountNumber || w.walletType}
                    </p>
                  </div>
                </div>
                <p
                  className={`shrink-0 whitespace-nowrap text-sm font-bold tabular-nums ${
                    Number(w.currentBalance) < 0 ? "text-rose-600" : "text-slate-900"
                  }`}
                >
                  {formatCurrency(w.currentBalance)}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Aktivitas Jurnal Terbaru</CardTitle>
            <Link
              href="/reports"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
            >
              Laporan
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {recentJournals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-10 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  Belum ada transaksi yang tercatat
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Mulai dari membuat invoice pertama atau mencatat kas masuk/keluar.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentJournals.map((j) => (
                  <div key={j.id} className="space-y-1.5 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
                        {j.memo || j.entryNo}
                      </p>
                      <p className="shrink-0 whitespace-nowrap text-sm font-bold tabular-nums text-slate-900">
                        {formatCurrency(j.totalDebit.toString())}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono text-[11px] whitespace-nowrap">
                        {j.entryNo}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">
                        {formatDateID(j.entryDate)}
                      </span>
                      <Badge variant="info" className="px-2 py-0.5 text-[10px]">
                        {j.referenceType}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
