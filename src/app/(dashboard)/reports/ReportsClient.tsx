"use client";

import * as React from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { formatCurrency } from "@/lib/utils";

type ReportTab = "PNL" | "BALANCE_SHEET" | "CASHFLOW" | "TRIAL_BALANCE" | "LEDGER" | "AGING" | "TAX";

interface TaxSummaryData {
  period: { from: string; to: string };
  outputVat: Array<{ id: string; invoiceNo: string; issueDate: string; customerName: string; dpp: string; ppn: string }>;
  inputVat: Array<{ id: string; expenseNo: string; expenseDate: string; supplierName: string; dpp: string; ppn: string }>;
  pph23: Array<{ id: string; paymentNo: string; paymentDate: string; customerName: string; withholdingAmount: string }>;
  summary: {
    totalOutputVat: string;
    totalInputVat: string;
    netVat: string;
    vatStatus: string;
    totalPph23: string;
  };
}

interface PnlData {
  period: { from: string; to: string };
  revenue: Array<{ code: string; name: string; amount: string }>;
  cogs: Array<{ code: string; name: string; amount: string }>;
  expenses: Array<{ code: string; name: string; amount: string }>;
  summary: {
    totalRevenue: string;
    totalCogs: string;
    grossProfit: string;
    totalExpenses: string;
    netProfit: string;
  };
}

interface BalanceSheetData {
  asOf: string;
  assets: Array<{ code: string; name: string; amount: string }>;
  liabilities: Array<{ code: string; name: string; amount: string }>;
  equity: Array<{ code: string; name: string; amount: string }>;
  summary: {
    totalAssets: string;
    totalLiabilities: string;
    totalEquity: string;
    totalLiabilitiesAndEquity: string;
    isBalanced: boolean;
  };
}

interface CashFlowData {
  openingCash: string;
  inflows: Array<{ label: string; amount: string }>;
  outflows: Array<{ label: string; amount: string }>;
  totalInflow: string;
  totalOutflow: string;
  netCashFlow: string;
  closingCash: string;
}

interface TrialBalanceData {
  rows: Array<{
    code: string;
    name: string;
    openingDebit: string;
    openingCredit: string;
    periodDebit: string;
    periodCredit: string;
    endingDebit: string;
    endingCredit: string;
  }>;
  totals: {
    periodDebit: string;
    periodCredit: string;
    endingDebit: string;
    endingCredit: string;
    isBalanced: boolean;
  };
}

interface GeneralLedgerData {
  account: { code: string; name: string; normalBalance: string };
  openingBalance: string;
  closingBalance: string;
  entries: Array<{
    id: string;
    entryDate: string;
    entryNo: string;
    referenceType: string;
    description: string;
    debit: string;
    credit: string;
    balance: string;
  }>;
}

interface AgingBucket {
  current: string;
  days1to30: string;
  days31to60: string;
  days61to90: string;
  over90: string;
  total: string;
}

interface AgingData {
  asOf: string;
  receivablesSummary: AgingBucket;
  payablesSummary: AgingBucket;
  receivables: Array<{ id: string; docNo: string; contactName: string; dueDate: string; daysOverdue: number; balanceDue: string }>;
  payables: Array<{ id: string; docNo: string; contactName: string; dueDate: string; daysOverdue: number; balanceDue: string }>;
}

export function ReportsClient({
  defaultFrom,
  defaultTo,
  costCenters,
  accounts,
}: {
  defaultFrom: string;
  defaultTo: string;
  costCenters: Array<{ id: string; code: string; name: string }>;
  accounts: Array<{ id: string; code: string; name: string }>;
}) {
  const [tab, setTab] = React.useState<ReportTab>("PNL");
  const [from, setFrom] = React.useState(defaultFrom);
  const [to, setTo] = React.useState(defaultTo);
  const [costCenterId, setCostCenterId] = React.useState("");
  const [accountId, setAccountId] = React.useState(accounts[0]?.id || "");
  const [loading, setLoading] = React.useState(false);

  const [pnl, setPnl] = React.useState<PnlData | null>(null);
  const [bs, setBs] = React.useState<BalanceSheetData | null>(null);
  const [cashFlow, setCashFlow] = React.useState<CashFlowData | null>(null);
  const [tb, setTb] = React.useState<TrialBalanceData | null>(null);
  const [gl, setGl] = React.useState<GeneralLedgerData | null>(null);
  const [aging, setAging] = React.useState<AgingData | null>(null);
  const [taxData, setTaxData] = React.useState<TaxSummaryData | null>(null);

  const fetchReport = React.useCallback(async () => {
    setLoading(true);
    try {
      if (tab === "PNL") {
        const qs = new URLSearchParams({ from, to, ...(costCenterId ? { costCenterId } : {}) });
        const json = await (await fetch(`/api/v1/reports/profit-loss?${qs}`)).json();
        if (json.ok) setPnl(json.data);
      } else if (tab === "BALANCE_SHEET") {
        const json = await (await fetch(`/api/v1/reports/balance-sheet?asOf=${to}`)).json();
        if (json.ok) setBs(json.data);
      } else if (tab === "CASHFLOW") {
        const json = await (await fetch(`/api/v1/reports/cash-flow?from=${from}&to=${to}`)).json();
        if (json.ok) setCashFlow(json.data);
      } else if (tab === "TRIAL_BALANCE") {
        const json = await (await fetch(`/api/v1/reports/trial-balance?from=${from}&to=${to}`)).json();
        if (json.ok) setTb(json.data);
      } else if (tab === "LEDGER" && accountId) {
        const qs = new URLSearchParams({ accountId, from, to });
        const json = await (await fetch(`/api/v1/reports/general-ledger?${qs}`)).json();
        if (json.ok) setGl(json.data);
      } else if (tab === "AGING") {
        const json = await (await fetch(`/api/v1/reports/aging?asOf=${to}`)).json();
        if (json.ok) setAging(json.data);
      } else if (tab === "TAX") {
        const json = await (await fetch(`/api/v1/reports/tax-summary?from=${from}&to=${to}`)).json();
        if (json.ok) setTaxData(json.data);
      }
    } finally {
      setLoading(false);
    }
  }, [tab, from, to, costCenterId, accountId]);

  React.useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const applyPresetRange = (preset: "THIS_MONTH" | "LAST_MONTH" | "THIS_YEAR") => {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    if (preset === "THIS_MONTH") {
      setFrom(new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10));
      setTo(new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10));
    } else if (preset === "LAST_MONTH") {
      setFrom(new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10));
      setTo(new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10));
    } else {
      setFrom(`${y}-01-01`);
      setTo(`${y}-12-31`);
    }
  };

  const exportUrl = (format: "csv" | "pdf") => {
    if (tab === "PNL") {
      return `/api/v1/reports/profit-loss?${new URLSearchParams({ from, to, format, ...(costCenterId ? { costCenterId } : {}) })}`;
    }
    if (tab === "BALANCE_SHEET") {
      return `/api/v1/reports/balance-sheet?${new URLSearchParams({ asOf: to, format })}`;
    }
    if (tab === "CASHFLOW") {
      return `/api/v1/reports/cash-flow?${new URLSearchParams({ from, to, format })}`;
    }
    if (tab === "TRIAL_BALANCE") {
      return `/api/v1/reports/trial-balance?${new URLSearchParams({ from, to, format })}`;
    }
    if (tab === "LEDGER") {
      return `/api/v1/reports/general-ledger?${new URLSearchParams({ accountId, from, to, format: "csv" })}`;
    }
    if (tab === "TAX") {
      return `/api/v1/reports/tax-summary?${new URLSearchParams({ from, to, format })}`;
    }
    return `/api/v1/reports/aging?${new URLSearchParams({ asOf: to, format })}`;
  };

  const isSingleDate = tab === "AGING" || tab === "BALANCE_SHEET";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Laporan Keuangan
          </h1>
          <p className="text-sm text-slate-500">
            Laporan akuntansi lengkap real-time dari buku besar double-entry.
          </p>
        </div>
        <div className="flex gap-2">
          <a href={exportUrl("csv")}>
            <Button variant="outline" size="sm">
              <FileSpreadsheet className="h-4 w-4" />
              CSV
            </Button>
          </a>
          {tab === "TAX" && (
            <a href={`/api/v1/reports/tax-summary?from=${from}&to=${to}&format=efaktur`}>
              <Button size="sm">
                <Download className="h-4 w-4" />
                e-Faktur CSV
              </Button>
            </a>
          )}
          {tab !== "LEDGER" && tab !== "TAX" && (
            <a href={exportUrl("pdf")} target="_blank" rel="noreferrer">
              <Button variant="outline" size="sm">
                <Download className="h-4 w-4" />
                PDF
              </Button>
            </a>
          )}
        </div>
      </div>

      {/* 7 Report Tabs */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ["PNL", "Laba Rugi"],
            ["BALANCE_SHEET", "Neraca"],
            ["CASHFLOW", "Arus Kas"],
            ["TRIAL_BALANCE", "Neraca Saldo"],
            ["LEDGER", "Buku Besar"],
            ["AGING", "Aging Piutang/Utang"],
            ["TAX", "Pajak & e-Faktur"],
          ] as Array<[ReportTab, string]>
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              tab === k
                ? "bg-teal-700 text-white"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-end">
          {!isSingleDate && (
            <Input
              label="Dari Tanggal"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          )}
          <Input
            label={isSingleDate ? "Per Tanggal" : "Sampai Tanggal"}
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
          {tab === "LEDGER" && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Pilih Akun CoA</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm sm:w-auto sm:min-w-[220px]"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {tab === "PNL" && costCenters.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Proyek / Cabang</label>
              <select
                value={costCenterId}
                onChange={(e) => setCostCenterId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm sm:w-auto sm:min-w-[220px]"
              >
                <option value="">Semua</option>
                {costCenters.map((cc) => (
                  <option key={cc.id} value={cc.id}>
                    {cc.code} — {cc.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {!isSingleDate && (
            <div className="flex flex-wrap gap-1.5 pb-0.5">
              <Button variant="ghost" size="sm" onClick={() => applyPresetRange("THIS_MONTH")}>
                Bulan Ini
              </Button>
              <Button variant="ghost" size="sm" onClick={() => applyPresetRange("LAST_MONTH")}>
                Bulan Lalu
              </Button>
              <Button variant="ghost" size="sm" onClick={() => applyPresetRange("THIS_YEAR")}>
                Tahun Ini
              </Button>
            </div>
          )}
        </div>
      </Card>

      {loading && (
        <Card className="p-8 text-center text-sm text-slate-500">Menghitung laporan...</Card>
      )}

      {/* P&L */}
      {!loading && tab === "PNL" && pnl && (
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Total Pendapatan</p>
              <p className="mt-1 text-lg font-bold tabular-nums">{formatCurrency(pnl.summary.totalRevenue)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Total Beban &amp; HPP</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-rose-700">
                {formatCurrency(Number(pnl.summary.totalCogs) + Number(pnl.summary.totalExpenses))}
              </p>
            </div>
            <div className="rounded-xl bg-teal-50 p-4">
              <p className="text-xs font-semibold text-teal-800">Laba Bersih</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-teal-900">{formatCurrency(pnl.summary.netProfit)}</p>
            </div>
          </div>
          <ReportSection title="PENDAPATAN" items={pnl.revenue} total={pnl.summary.totalRevenue} />
          {pnl.cogs.length > 0 && <ReportSection title="HPP / BIAYA POKOK" items={pnl.cogs} total={pnl.summary.totalCogs} />}
          <ReportSection title="BEBAN OPERASIONAL" items={pnl.expenses} total={pnl.summary.totalExpenses} />
          <div className="flex items-center justify-between border-t-2 border-slate-900 pt-3 text-base font-bold">
            <span>LABA (RUGI) BERSIH</span>
            <span className="tabular-nums text-teal-800">{formatCurrency(pnl.summary.netProfit)}</span>
          </div>
        </Card>
      )}

      {/* Balance Sheet */}
      {!loading && tab === "BALANCE_SHEET" && bs && (
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Neraca per {bs.asOf}</h2>
            <Badge variant={bs.summary.isBalanced ? "success" : "danger"}>
              {bs.summary.isBalanced ? "Seimbang (Aset = Kewajiban + Ekuitas)" : "Tidak Seimbang"}
            </Badge>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <ReportSection title="ASET" items={bs.assets} total={bs.summary.totalAssets} />
            <div className="space-y-5">
              <ReportSection title="KEWAJIBAN" items={bs.liabilities} total={bs.summary.totalLiabilities} />
              <ReportSection title="EKUITAS" items={bs.equity} total={bs.summary.totalEquity} />
              <div className="flex justify-between border-t-2 border-slate-900 pt-2 text-sm font-bold">
                <span>TOTAL KEWAJIBAN + EKUITAS</span>
                <span className="tabular-nums text-teal-800">
                  {formatCurrency(bs.summary.totalLiabilitiesAndEquity)}
                </span>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Cash Flow */}
      {!loading && tab === "CASHFLOW" && cashFlow && (
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs text-slate-500">Saldo Awal</p>
              <p className="mt-1 text-sm font-bold tabular-nums">{formatCurrency(cashFlow.openingCash)}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3.5">
              <p className="text-xs text-emerald-700">Kas Masuk</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-emerald-800">+{formatCurrency(cashFlow.totalInflow)}</p>
            </div>
            <div className="rounded-xl bg-rose-50 p-3.5">
              <p className="text-xs text-rose-700">Kas Keluar</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-rose-800">-{formatCurrency(cashFlow.totalOutflow)}</p>
            </div>
            <div className="rounded-xl bg-teal-50 p-3.5">
              <p className="text-xs text-teal-800">Saldo Akhir</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-teal-900">{formatCurrency(cashFlow.closingCash)}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-700">Kas Masuk</h3>
              <div className="divide-y divide-slate-100 text-sm">
                {cashFlow.inflows.map((i) => (
                  <div key={i.label} className="flex items-start justify-between gap-3 py-2">
                    <span className="min-w-0 flex-1 text-slate-700">{i.label}</span>
                    <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-emerald-700">+{formatCurrency(i.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-rose-700">Kas Keluar</h3>
              <div className="divide-y divide-slate-100 text-sm">
                {cashFlow.outflows.map((o) => (
                  <div key={o.label} className="flex items-start justify-between gap-3 py-2">
                    <span className="min-w-0 flex-1 text-slate-700">{o.label}</span>
                    <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-rose-600">-{formatCurrency(o.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Trial Balance */}
      {!loading && tab === "TRIAL_BALANCE" && tb && (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
            <h2 className="text-sm font-bold text-slate-900">Neraca Saldo</h2>
            <Badge variant={tb.totals.isBalanced ? "success" : "danger"}>
              {tb.totals.isBalanced ? "Seimbang" : "Tidak Seimbang"}
            </Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Akun</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Mutasi Debit</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Mutasi Kredit</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Akhir Debit</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Akhir Kredit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tb.rows.map((r) => (
                  <tr key={r.code}>
                    <td className="px-4 py-2.5 font-medium text-slate-800">
                      <span className="mr-2 font-mono text-slate-400">{r.code}</span>
                      {r.name}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{formatCurrency(r.periodDebit)}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{formatCurrency(r.periodCredit)}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap font-semibold tabular-nums">{formatCurrency(r.endingDebit)}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap font-semibold tabular-nums">{formatCurrency(r.endingCredit)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 font-bold text-slate-900">
                <tr>
                  <td className="px-4 py-3">TOTAL</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">{formatCurrency(tb.totals.periodDebit)}</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">{formatCurrency(tb.totals.periodCredit)}</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">{formatCurrency(tb.totals.endingDebit)}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{formatCurrency(tb.totals.endingCredit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}

      {/* General Ledger */}
      {!loading && tab === "LEDGER" && gl && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm">
            <div>
              <span className="font-mono text-xs font-bold text-teal-700 mr-2">{gl.account.code}</span>
              <span className="font-bold text-slate-900">{gl.account.name}</span>
            </div>
            <div className="text-xs text-slate-600">
              Awal: <strong>{formatCurrency(gl.openingBalance)}</strong> · Akhir:{" "}
              <strong className="text-teal-800">{formatCurrency(gl.closingBalance)}</strong>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5 whitespace-nowrap">Tanggal</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Jurnal</th>
                  <th className="px-3 py-2.5">Keterangan</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Debit</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Kredit</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {gl.entries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      Tidak ada mutasi pada periode ini.
                    </td>
                  </tr>
                ) : (
                  gl.entries.map((e) => (
                    <tr key={e.id}>
                      <td className="px-4 py-2.5 whitespace-nowrap">{e.entryDate}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-mono text-teal-700">{e.entryNo}</td>
                      <td className="px-3 py-2.5 text-slate-700">{e.description}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{Number(e.debit) > 0 ? formatCurrency(e.debit) : "-"}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{Number(e.credit) > 0 ? formatCurrency(e.credit) : "-"}</td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap font-semibold tabular-nums">{formatCurrency(e.balance)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Aging */}
      {!loading && tab === "AGING" && aging && (
        <div className="space-y-5">
          <AgingSection title="Umur Piutang (Tagihan Pelanggan)" summary={aging.receivablesSummary} rows={aging.receivables} />
          <AgingSection title="Umur Utang (Tagihan Biaya Supplier)" summary={aging.payablesSummary} rows={aging.payables} />
        </div>
      )}

      {/* Tax Summary & e-Faktur */}
      {!loading && tab === "TAX" && taxData && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs text-slate-500">PPN Keluaran</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">{formatCurrency(taxData.summary.totalOutputVat)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-slate-500">PPN Masukan</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">{formatCurrency(taxData.summary.totalInputVat)}</p>
            </Card>
            <Card className="p-4 bg-teal-50 border-teal-200">
              <p className="text-xs font-semibold text-teal-800">PPN ({taxData.summary.vatStatus})</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-teal-900">{formatCurrency(taxData.summary.netVat)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-slate-500">PPh 23 Dipotong</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-amber-700">{formatCurrency(taxData.summary.totalPph23)}</p>
            </Card>
          </div>
          <Card className="p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">PPN Keluaran (Invoice Penjualan)</h3>
            {taxData.outputVat.length === 0 ? (
              <p className="text-xs text-slate-400">Tidak ada invoice ber-PPN pada periode ini.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {taxData.outputVat.map((o) => (
                  <div key={o.id} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-900">{o.invoiceNo} · {o.customerName}</p>
                      <p className="text-slate-500">{o.issueDate} · DPP {formatCurrency(o.dpp)}</p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap font-bold tabular-nums text-slate-900">{formatCurrency(o.ppn)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card className="p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">PPN Masukan (Biaya &amp; Pembelian)</h3>
            {taxData.inputVat.length === 0 ? (
              <p className="text-xs text-slate-400">Tidak ada PPN Masukan pada periode ini.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {taxData.inputVat.map((i) => (
                  <div key={i.id} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-900">{i.expenseNo} · {i.supplierName}</p>
                      <p className="text-slate-500">{i.expenseDate} · DPP {formatCurrency(i.dpp)}</p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap font-bold tabular-nums text-emerald-700">{formatCurrency(i.ppn)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

function ReportSection({ title, items, total }: { title: string; items: Array<{ code: string; name: string; amount: string }>; total: string }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{title}</h3>
      {items.length === 0 ? (
        <p className="text-xs text-slate-400">Belum ada transaksi.</p>
      ) : (
        <div className="divide-y divide-slate-100 text-sm">
          {items.map((it) => (
            <div key={it.code} className="flex items-start justify-between gap-3 py-2">
              <span className="min-w-0 flex-1 text-slate-700">
                <span className="mr-2 font-mono text-xs text-slate-400">{it.code}</span>
                {it.name}
              </span>
              <span className="shrink-0 whitespace-nowrap font-medium tabular-nums">{formatCurrency(it.amount)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="mt-1 flex items-center justify-between gap-3 border-t border-slate-200 pt-2 text-sm font-bold">
        <span className="min-w-0 flex-1">Total {title}</span>
        <span className="shrink-0 whitespace-nowrap tabular-nums">{formatCurrency(total)}</span>
      </div>
    </div>
  );
}

function AgingSection({ title, summary, rows }: { title: string; summary: AgingBucket; rows: Array<{ id: string; docNo: string; contactName: string; dueDate: string; daysOverdue: number; balanceDue: string }> }) {
  return (
    <Card className="p-5 space-y-4">
      <h2 className="text-sm font-bold text-slate-900">{title}</h2>
      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-6">
        {[
          ["Belum Tempo", summary.current],
          ["1-30 Hr", summary.days1to30],
          ["31-60 Hr", summary.days31to60],
          ["61-90 Hr", summary.days61to90],
          [">90 Hr", summary.over90],
          ["Total", summary.total],
        ].map(([label, val], idx) => (
          <div key={label} className={`rounded-xl p-3 ${idx === 5 ? "bg-teal-50 text-teal-900" : "bg-slate-50 text-slate-700"}`}>
            <p className="text-[11px] opacity-75">{label}</p>
            <p className="mt-0.5 font-bold tabular-nums">{formatCurrency(val)}</p>
          </div>
        ))}
      </div>
      {rows.length > 0 && (
        <div className="divide-y divide-slate-100 text-xs">
          {rows.map((r) => (
            <div key={r.id} className="flex items-start justify-between gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-slate-900">{r.docNo} · {r.contactName}</p>
                <p className="text-slate-500">Jatuh tempo: {r.dueDate}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {r.daysOverdue > 0 && <Badge variant="danger">+{r.daysOverdue} hr</Badge>}
                <span className="whitespace-nowrap font-bold tabular-nums">{formatCurrency(r.balanceDue)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
