"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Download, Upload } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { formatCurrency } from "@/lib/utils";

interface RecData {
  wallet: { id: string; name: string; accountNumber: string | null };
  ledgerBalance: string;
  counts: { total: number; matched: number; unmatched: number; ignored: number };
  statements: Array<{
    id: string;
    txDate: string;
    description: string;
    debit: string;
    credit: string;
    matchStatus: "UNMATCHED" | "MATCHED" | "IGNORED";
    suggestion: {
      journalLineId: string;
      entryNo: string;
      entryDate: string;
      memo: string;
      confidence: "HIGH" | "MEDIUM";
    } | null;
  }>;
  candidates: Array<{
    id: string;
    entryNo: string;
    entryDate: string;
    memo: string;
    debit: string;
    credit: string;
  }>;
}

const SAMPLE_CSV = `Tanggal,Keterangan,Debit,Kredit,Saldo
2026-12-24,Transfer masuk pembayaran invoice,0,5550000,15550000
2026-12-24,Biaya listrik kantor,500000,0,15050000`;

export function ReconcileClient({
  wallets,
}: {
  wallets: Array<{ id: string; name: string }>;
}) {
  const [walletId, setWalletId] = React.useState(wallets[0]?.id || "");
  const [data, setData] = React.useState<RecData | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [importing, setImporting] = React.useState(false);
  const [msg, setMsg] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const loadData = React.useCallback(async (id: string) => {
    if (!id) return;
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/v1/reconciliation?financialAccountId=${id}`);
    const json = await res.json();
    setLoading(false);
    if (json.ok) setData(json.data);
    else setError(json.error?.message || "Gagal memuat data rekonsiliasi.");
  }, []);

  React.useEffect(() => {
    loadData(walletId);
  }, [walletId, loadData]);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file || !walletId) return;
    setImporting(true);
    setMsg(null);
    setError(null);
    try {
      const csvText = await file.text();
      const res = await fetch("/api/v1/reconciliation/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ financialAccountId: walletId, csvText }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Gagal mengimpor CSV mutasi.");
        return;
      }
      setMsg(`Berhasil mengimpor ${json.data.importedCount} baris mutasi bank.`);
      await loadData(walletId);
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "contoh-mutasi-bank.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleMatch = async (stId: string, journalLineId: string) => {
    if (!journalLineId) return;
    const res = await fetch(`/api/v1/reconciliation/${stId}/match`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ journalLineId }),
    });
    if (res.ok) await loadData(walletId);
  };

  const handleStatus = async (stId: string, status: "IGNORED" | "UNMATCHED") => {
    const res = await fetch(`/api/v1/reconciliation/${stId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) await loadData(walletId);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Link href="/cashbook">
            <Button variant="ghost" size="icon"><ArrowLeft className="h-4.5 w-4.5" /></Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Rekonsiliasi Mutasi Bank (CSV)
            </h1>
            <p className="text-xs text-slate-500">
              Impor CSV rekening koran dan cocokkan otomatis dengan transaksi buku besar.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleDownloadSample}>
            <Download className="h-4 w-4" /> Contoh CSV
          </Button>
          <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-teal-700 px-3 text-xs font-semibold text-white hover:bg-teal-800">
            <Upload className="h-3.5 w-3.5" />
            {importing ? "Mengimpor..." : "Impor CSV Bank"}
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => handleFileUpload(e.target.files?.[0])}
            />
          </label>
        </div>
      </div>

      <Card className="p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-3">
          <label className="text-xs font-semibold text-slate-600">Pilih Rekening:</label>
          <select
            value={walletId}
            onChange={(e) => setWalletId(e.target.value)}
            className="h-9 w-full max-w-full rounded-xl border border-slate-300 bg-white px-3 text-sm sm:w-auto sm:min-w-[200px]"
          >
            {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
        {data && (
          <div className="flex flex-wrap gap-4 text-xs">
            <span>Saldo Buku: <strong className="tabular-nums text-teal-800">{formatCurrency(data.ledgerBalance)}</strong></span>
            <span>Cocok: <strong className="text-emerald-700">{data.counts.matched}</strong></span>
            <span>Belum Cocok: <strong className="text-amber-700">{data.counts.unmatched}</strong></span>
          </div>
        )}
      </Card>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">{msg}</div>}
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</div>}

      <Card className="overflow-hidden">
        {loading ? (
          <p className="p-8 text-center text-sm text-slate-500">Memuat mutasi...</p>
        ) : !data || data.statements.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">
            Belum ada mutasi bank yang diimpor. Klik <strong>Impor CSV Bank</strong> untuk memulai.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.statements.map((st) => {
              const isIn = Number(st.credit) > 0;
              const amt = isIn ? st.credit : st.debit;
              return (
                <div key={st.id} className="space-y-2 px-5 py-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{st.description}</span>
                        <Badge
                          variant={
                            st.matchStatus === "MATCHED"
                              ? "success"
                              : st.matchStatus === "IGNORED"
                                ? "neutral"
                                : "warning"
                          }
                        >
                          {st.matchStatus}
                        </Badge>
                      </div>
                      <p className="text-slate-500">{st.txDate}</p>
                    </div>
                    <span className={`text-sm font-bold tabular-nums ${isIn ? "text-emerald-700" : "text-rose-600"}`}>
                      {isIn ? "+" : "-"}
                      {formatCurrency(amt)}
                    </span>
                  </div>

                  {st.matchStatus === "UNMATCHED" && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {st.suggestion && (
                        <Button size="sm" onClick={() => handleMatch(st.id, st.suggestion!.journalLineId)}>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Cocokkan: {st.suggestion.entryNo} ({st.suggestion.confidence})
                        </Button>
                      )}
                      <select
                        defaultValue=""
                        onChange={(e) => handleMatch(st.id, e.target.value)}
                        className="h-8 w-full min-w-0 max-w-full rounded-lg border border-slate-200 bg-white px-2 text-xs sm:w-auto sm:max-w-[360px]"
                      >
                        <option value="">Pilih jurnal manual...</option>
                        {data.candidates.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.entryDate} · {c.entryNo} · {c.memo.slice(0, 28)} ({formatCurrency(Number(c.debit) > 0 ? c.debit : c.credit)})
                          </option>
                        ))}
                      </select>
                      <Button variant="ghost" size="sm" onClick={() => handleStatus(st.id, "IGNORED")}>
                        Abaikan
                      </Button>
                    </div>
                  )}

                  {st.matchStatus !== "UNMATCHED" && (
                    <button
                      type="button"
                      onClick={() => handleStatus(st.id, "UNMATCHED")}
                      className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 hover:underline cursor-pointer"
                    >
                      Batalkan status
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
