"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Building,
  Plus,
  RotateCcw,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { formatCurrency } from "@/lib/utils";

interface WalletItem {
  id: string;
  name: string;
  walletType: string;
  bankName: string | null;
  accountNumber: string | null;
  currentBalance: string;
}

interface AccountOption {
  id: string;
  code: string;
  name: string;
  category: string;
}

interface CashTxItem {
  id: string;
  txNo: string;
  txType: "CASH_IN" | "CASH_OUT" | "TRANSFER";
  txDate: string;
  amount: string;
  description: string;
  status: "POSTED" | "VOID";
  fromFinancialAccount: { id: string; name: string } | null;
  toFinancialAccount: { id: string; name: string } | null;
  counterpartAccount: { id: string; code: string; name: string } | null;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function CashbookClient({
  initialWallets,
  initialTxs,
  accounts,
}: {
  initialWallets: WalletItem[];
  initialTxs: CashTxItem[];
  accounts: AccountOption[];
}) {
  const searchParams = useSearchParams();
  const [wallets, setWallets] = React.useState(initialWallets);
  const [txs, setTxs] = React.useState(initialTxs);
  const [txSheetOpen, setTxSheetOpen] = React.useState(false);
  const [walletSheetOpen, setWalletSheetOpen] = React.useState(false);
  const [filterType, setFilterType] = React.useState("ALL");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [form, setForm] = React.useState({
    txType: "CASH_IN" as "CASH_IN" | "CASH_OUT" | "TRANSFER",
    txDate: todayISO(),
    fromFinancialAccountId: initialWallets[0]?.id || "",
    toFinancialAccountId: initialWallets[0]?.id || "",
    counterpartAccountId: "",
    amount: "",
    description: "",
  });

  const [walletForm, setWalletForm] = React.useState({
    walletType: "BANK",
    name: "",
    bankName: "",
    accountNumber: "",
    accountHolder: "",
    openingBalance: "",
    showOnInvoice: true,
  });

  React.useEffect(() => {
    const action = searchParams.get("action");
    if (action === "in") openTxSheet("CASH_IN");
    if (action === "out") openTxSheet("CASH_OUT");
    if (action === "transfer") openTxSheet("TRANSFER");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const reloadAll = async () => {
    const [wRes, tRes] = await Promise.all([
      fetch("/api/v1/accounts/financial"),
      fetch("/api/v1/cash-transactions"),
    ]);
    const wJson = await wRes.json();
    const tJson = await tRes.json();
    if (wJson.ok) setWallets(wJson.data);
    if (tJson.ok) {
      setTxs(
        tJson.data.map((r: Record<string, unknown>) => ({
          ...r,
          amount: String(r.amount),
          txDate: String(r.txDate).slice(0, 10),
        }))
      );
    }
  };

  const openTxSheet = (type: "CASH_IN" | "CASH_OUT" | "TRANSFER") => {
    setError(null);
    const defaultCounterpart =
      type === "CASH_IN"
        ? accounts.find((a) => a.category === "REVENUE" || a.category === "EQUITY")?.id || ""
        : accounts.find((a) => a.category === "EXPENSE" || a.category === "COGS")?.id || "";
    setForm({
      txType: type,
      txDate: todayISO(),
      fromFinancialAccountId: wallets[0]?.id || "",
      toFinancialAccountId:
        type === "TRANSFER" && wallets[1] ? wallets[1].id : wallets[0]?.id || "",
      counterpartAccountId: defaultCounterpart,
      amount: "",
      description: "",
    });
    setTxSheetOpen(true);
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/cash-transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Gagal menyimpan transaksi.");
        return;
      }
      setTxSheetOpen(false);
      await reloadAll();
    } catch {
      setError("Koneksi gagal.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/accounts/financial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(walletForm),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Gagal menambah akun kas/bank.");
        return;
      }
      setWalletSheetOpen(false);
      await reloadAll();
    } catch {
      setError("Koneksi gagal.");
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async (tx: CashTxItem) => {
    const reason = prompt(`Alasan membatalkan (VOID) ${tx.txNo}:`);
    if (!reason || reason.trim().length < 3) return;
    const res = await fetch(`/api/v1/cash-transactions/${tx.id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      alert(json.error?.message || "Gagal membatalkan transaksi.");
      return;
    }
    await reloadAll();
  };

  const filteredTxs = txs.filter(
    (t) => filterType === "ALL" || t.txType === filterType
  );

  const counterpartOptions =
    form.txType === "CASH_IN"
      ? accounts.filter((a) => ["REVENUE", "EQUITY", "LIABILITY"].includes(a.category))
      : accounts.filter((a) => ["EXPENSE", "COGS", "EQUITY", "LIABILITY"].includes(a.category));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Kas &amp; Bank
          </h1>
          <p className="text-sm text-slate-500">
            Pantau saldo real-time, catat kas masuk/keluar, dan transfer antar rekening.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/cashbook/reconcile">
            <Button variant="outline" size="sm">
              Rekonsiliasi Bank
            </Button>
          </Link>
          <Button variant="outline" size="sm" onClick={() => openTxSheet("TRANSFER")}>
            <ArrowLeftRight className="h-4 w-4" />
            Transfer
          </Button>
          <Button variant="outline" size="sm" onClick={() => openTxSheet("CASH_OUT")}>
            <ArrowUpRight className="h-4 w-4 text-rose-600" />
            Kas Keluar
          </Button>
          <Button size="sm" onClick={() => openTxSheet("CASH_IN")}>
            <ArrowDownLeft className="h-4 w-4" />
            Kas Masuk
          </Button>
        </div>
      </div>

      {/* Wallet Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {wallets.map((w) => (
          <Card key={w.id} className="p-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                {w.walletType === "BANK" ? (
                  <Building className="h-4.5 w-4.5" />
                ) : (
                  <Wallet className="h-4.5 w-4.5" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">{w.name}</p>
                <p className="truncate text-xs text-slate-500">
                  {w.accountNumber || w.walletType}
                </p>
              </div>
            </div>
            <p className="mt-3 text-lg font-bold tabular-nums text-slate-900">
              {formatCurrency(w.currentBalance)}
            </p>
          </Card>
        ))}

        <button
          type="button"
          onClick={() => {
            setError(null);
            setWalletSheetOpen(true);
          }}
          className="flex min-h-[104px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-slate-300 bg-white/70 p-4 text-xs font-semibold text-slate-600 hover:border-teal-500 hover:text-teal-700 cursor-pointer"
        >
          <Plus className="h-5 w-5" />
          Tambah Rekening / Dompet
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {[
          ["ALL", "Semua"],
          ["CASH_IN", "Kas Masuk"],
          ["CASH_OUT", "Kas Keluar"],
          ["TRANSFER", "Transfer"],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilterType(k)}
            className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              filterType === k
                ? "bg-teal-700 text-white"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Transaction List */}
      <Card className="overflow-hidden">
        {filteredTxs.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Belum ada transaksi kas manual
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Klik Kas Masuk, Kas Keluar, atau Transfer untuk mulai mencatat.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredTxs.map((tx) => {
              const isVoid = tx.status === "VOID";
              return (
                <div
                  key={tx.id}
                  className={`flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5 ${
                    isVoid ? "bg-slate-50/70 opacity-60" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`min-w-0 truncate text-sm font-semibold text-slate-900 ${isVoid ? "line-through" : ""}`}>
                        {tx.description}
                      </p>
                      {isVoid && <Badge variant="danger">VOID</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {tx.txDate} · {tx.txNo} ·{" "}
                      {tx.txType === "TRANSFER"
                        ? `${tx.fromFinancialAccount?.name} → ${tx.toFinancialAccount?.name}`
                        : tx.txType === "CASH_IN"
                          ? `Ke ${tx.toFinancialAccount?.name} (${tx.counterpartAccount?.name || ""})`
                          : `Dari ${tx.fromFinancialAccount?.name} (${tx.counterpartAccount?.name || ""})`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                    <p
                      className={`whitespace-nowrap text-sm font-bold tabular-nums ${
                        tx.txType === "CASH_IN"
                          ? "text-emerald-700"
                          : tx.txType === "CASH_OUT"
                            ? "text-rose-600"
                            : "text-sky-700"
                      }`}
                    >
                      {tx.txType === "CASH_IN" ? "+" : tx.txType === "CASH_OUT" ? "-" : ""}
                      {formatCurrency(tx.amount)}
                    </p>
                    {!isVoid && (
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Void / Batalkan"
                        onClick={() => handleVoid(tx)}
                      >
                        <RotateCcw className="h-4 w-4 text-slate-400 hover:text-rose-600" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Cash Transaction Sheet */}
      <Sheet
        open={txSheetOpen}
        onClose={() => setTxSheetOpen(false)}
        title={
          form.txType === "CASH_IN"
            ? "Catat Kas Masuk"
            : form.txType === "CASH_OUT"
              ? "Catat Kas Keluar"
              : "Transfer Antar Rekening"
        }
      >
        <form onSubmit={handleSaveTx} className="space-y-3.5">
          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Tanggal *"
              type="date"
              value={form.txDate}
              onChange={(e) => setForm({ ...form, txDate: e.target.value })}
              required
            />
            <Input
              label="Nominal (Rp) *"
              type="number"
              min="1"
              step="0.01"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              required
            />
          </div>

          {(form.txType === "CASH_OUT" || form.txType === "TRANSFER") && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Rekening Asal *
              </label>
              <select
                value={form.fromFinancialAccountId}
                onChange={(e) =>
                  setForm({ ...form, fromFinancialAccountId: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                required
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({formatCurrency(w.currentBalance)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {(form.txType === "CASH_IN" || form.txType === "TRANSFER") && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Rekening Tujuan *
              </label>
              <select
                value={form.toFinancialAccountId}
                onChange={(e) =>
                  setForm({ ...form, toFinancialAccountId: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                required
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({formatCurrency(w.currentBalance)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {form.txType !== "TRANSFER" && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                {form.txType === "CASH_IN" ? "Sumber / Kategori *" : "Kategori Pengeluaran *"}
              </label>
              <select
                value={form.counterpartAccountId}
                onChange={(e) =>
                  setForm({ ...form, counterpartAccountId: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                required
              >
                <option value="">Pilih kategori akun...</option>
                {counterpartOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <Input
            label="Keterangan *"
            placeholder={
              form.txType === "TRANSFER"
                ? "Contoh: Setor tunai ke BCA"
                : "Contoh: Tambahan modal / pemasukan harian"
            }
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            required
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setTxSheetOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan Transaksi"}
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Add Wallet Sheet */}
      <Sheet
        open={walletSheetOpen}
        onClose={() => setWalletSheetOpen(false)}
        title="Tambah Akun Kas / Bank"
      >
        <form onSubmit={handleSaveWallet} className="space-y-3.5">
          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Tipe</label>
              <select
                value={walletForm.walletType}
                onChange={(e) => setWalletForm({ ...walletForm, walletType: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="BANK">Rekening Bank</option>
                <option value="CASH">Kas Tunai</option>
                <option value="EWALLET">E-Wallet</option>
              </select>
            </div>
            <Input
              label="Nama Akun *"
              placeholder="Contoh: BCA Utama"
              value={walletForm.name}
              onChange={(e) => setWalletForm({ ...walletForm, name: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Nama Bank / Provider"
              placeholder="BCA / Mandiri / OVO"
              value={walletForm.bankName}
              onChange={(e) => setWalletForm({ ...walletForm, bankName: e.target.value })}
            />
            <Input
              label="Nomor Rekening"
              value={walletForm.accountNumber}
              onChange={(e) => setWalletForm({ ...walletForm, accountNumber: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Atas Nama"
              value={walletForm.accountHolder}
              onChange={(e) => setWalletForm({ ...walletForm, accountHolder: e.target.value })}
            />
            <Input
              label="Saldo Awal (Rp)"
              type="number"
              min="0"
              step="0.01"
              value={walletForm.openingBalance}
              onChange={(e) => setWalletForm({ ...walletForm, openingBalance: e.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={walletForm.showOnInvoice}
              onChange={(e) =>
                setWalletForm({ ...walletForm, showOnInvoice: e.target.checked })
              }
              className="rounded border-slate-300 text-teal-700"
            />
            Tampilkan otomatis pada instruksi pembayaran invoice
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setWalletSheetOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan Akun"}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
