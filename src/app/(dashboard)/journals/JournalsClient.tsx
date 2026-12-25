"use client";

import * as React from "react";
import {
  ChevronDown,
  ChevronUp,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { formatCurrency } from "@/lib/utils";

interface JournalRow {
  id: string;
  entryNo: string;
  entryDate: string;
  referenceType: string;
  memo: string | null;
  status: "DRAFT" | "POSTED" | "VOID";
  totalDebit: string;
  totalCredit: string;
  creatorName: string | null;
  lines: Array<{
    id: string;
    accountCode: string;
    accountName: string;
    debit: string;
    credit: string;
    description: string | null;
  }>;
}

interface AccountOpt {
  id: string;
  code: string;
  name: string;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function JournalsClient({
  initialJournals,
  accounts,
  canManageManual,
}: {
  initialJournals: JournalRow[];
  accounts: AccountOpt[];
  canManageManual: boolean;
}) {
  const [journals, setJournals] = React.useState(initialJournals);
  const [refFilter, setRefFilter] = React.useState("ALL");
  const [expandedId, setExpandedId] = React.useState<string | null>(
    initialJournals[0]?.id ?? null
  );
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [entryDate, setEntryDate] = React.useState(todayISO());
  const [memo, setMemo] = React.useState("");
  const [lines, setLines] = React.useState([
    { accountId: accounts[0]?.id || "", debit: "", credit: "", description: "" },
    { accountId: accounts[1]?.id || "", debit: "", credit: "", description: "" },
  ]);

  const reload = async () => {
    const res = await fetch("/api/v1/journals");
    const json = await res.json();
    if (json.ok) {
      setJournals(
        json.data.map((j: Record<string, unknown>) => ({
          id: String(j.id),
          entryNo: String(j.entryNo),
          entryDate: String(j.entryDate).slice(0, 10),
          referenceType: String(j.referenceType),
          memo: (j.memo as string | null) ?? null,
          status: j.status as JournalRow["status"],
          totalDebit: String(j.totalDebit),
          totalCredit: String(j.totalCredit),
          creatorName: (j.creator as { fullName?: string } | null)?.fullName ?? null,
          lines: ((j.lines as Array<Record<string, unknown>>) || []).map((l) => {
            const acc = l.account as { code: string; name: string };
            return {
              id: String(l.id),
              accountCode: acc.code,
              accountName: acc.name,
              debit: String(l.debit),
              credit: String(l.credit),
              description: (l.description as string | null) ?? null,
            };
          }),
        }))
      );
    }
  };

  const totalDebit = lines.reduce((s, l) => s + Number(l.debit || 0), 0);
  const totalCredit = lines.reduce((s, l) => s + Number(l.credit || 0), 0);
  const isBalanced =
    totalDebit > 0 && Math.abs(totalDebit - totalCredit) < 0.005;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/journals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryDate,
          memo,
          lines: lines.map((l) => ({
            accountId: l.accountId,
            debit: l.debit || "0",
            credit: l.credit || "0",
            description: l.description,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Gagal memposting jurnal manual.");
        return;
      }
      setSheetOpen(false);
      setMemo("");
      await reload();
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async (j: JournalRow) => {
    const reason = prompt(`Alasan membatalkan (VOID) jurnal manual ${j.entryNo}:`);
    if (!reason || reason.trim().length < 3) return;
    const res = await fetch(`/api/v1/journals/${j.id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      alert(json.error?.message || "Gagal membatalkan jurnal.");
      return;
    }
    await reload();
  };

  const filtered = journals.filter(
    (j) => refFilter === "ALL" || j.referenceType === refFilter
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Jurnal Umum (General Journal)
          </h1>
          <p className="text-sm text-slate-500">
            Riwayat seluruh jurnal otomatis &amp; penyesuaian manual (double-entry).
          </p>
        </div>
        {canManageManual && (
          <Button
            onClick={() => {
              setError(null);
              setSheetOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Jurnal Manual
          </Button>
        )}
      </div>

      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {["ALL", "INVOICE", "PAYMENT", "CASH_TX", "EXPENSE", "MANUAL", "REVERSAL"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setRefFilter(k)}
            className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              refFilter === k
                ? "bg-teal-700 text-white"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            {k === "ALL" ? "Semua" : k}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <Card className="p-10 text-center text-sm text-slate-500">
            Belum ada entri jurnal untuk filter ini.
          </Card>
        ) : (
          filtered.map((j) => {
            const expanded = expandedId === j.id;
            return (
              <Card key={j.id} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : j.id)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-slate-50/70 sm:px-5 cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-teal-700">
                        {j.entryNo}
                      </span>
                      <Badge variant={j.status === "VOID" ? "danger" : "info"}>
                        {j.referenceType}
                      </Badge>
                      {j.status === "VOID" && <Badge variant="danger">VOID</Badge>}
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                      {j.memo || "-"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {j.entryDate} {j.creatorName ? `· ${j.creatorName}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="whitespace-nowrap text-sm font-bold tabular-nums text-slate-900">
                      {formatCurrency(j.totalDebit)}
                    </span>
                    {expanded ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {expanded && (
                  <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-5">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[420px] text-left text-xs">
                        <thead className="text-slate-400 uppercase">
                          <tr>
                            <th className="py-1.5">Akun</th>
                            <th className="py-1.5 text-right whitespace-nowrap">Debit</th>
                            <th className="py-1.5 text-right whitespace-nowrap">Kredit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/60">
                          {j.lines.map((l) => (
                            <tr key={l.id}>
                              <td className="py-2 pr-2">
                                <span className="mr-2 font-mono text-slate-400">
                                  {l.accountCode}
                                </span>
                                <span className="font-medium text-slate-800">
                                  {l.accountName}
                                </span>
                              </td>
                              <td className="py-2 text-right whitespace-nowrap font-semibold tabular-nums text-slate-900">
                                {Number(l.debit) > 0 ? formatCurrency(l.debit) : "-"}
                              </td>
                              <td className="py-2 text-right whitespace-nowrap font-semibold tabular-nums text-slate-900">
                                {Number(l.credit) > 0 ? formatCurrency(l.credit) : "-"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {canManageManual && j.referenceType === "MANUAL" && j.status === "POSTED" && (
                      <div className="mt-3 flex justify-end">
                        <Button variant="outline" size="sm" onClick={() => handleVoid(j)}>
                          <RotateCcw className="h-3.5 w-3.5 text-rose-600" />
                          Void Jurnal Manual
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>

      {/* Create Manual Journal Sheet */}
      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Posting Jurnal Manual"
        className="max-w-2xl"
      >
        <form onSubmit={handleSave} className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="Tanggal *"
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              required
            />
            <div className="sm:col-span-2">
              <Input
                label="Keterangan / Memo *"
                placeholder="Contoh: Penyesuaian penyusutan aset bulan ini"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-2.5">
            {lines.map((l, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 items-end gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3"
              >
                <div className="col-span-12 space-y-1 sm:col-span-5">
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Akun CoA
                  </label>
                  <select
                    value={l.accountId}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, accountId: e.target.value } : row
                        )
                      )
                    }
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                    required
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} — {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-5 sm:col-span-3">
                  <Input
                    label="Debit"
                    type="number"
                    min="0"
                    step="0.01"
                    value={l.debit}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, debit: e.target.value, credit: e.target.value ? "" : row.credit } : row
                        )
                      )
                    }
                  />
                </div>
                <div className="col-span-5 sm:col-span-3">
                  <Input
                    label="Kredit"
                    type="number"
                    min="0"
                    step="0.01"
                    value={l.credit}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, credit: e.target.value, debit: e.target.value ? "" : row.debit } : row
                        )
                      )
                    }
                  />
                </div>
                <div className="col-span-2 flex justify-end sm:col-span-1">
                  {lines.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setLines((prev) => [
                  ...prev,
                  { accountId: accounts[0]?.id || "", debit: "", credit: "", description: "" },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Baris
            </Button>
          </div>

          <div
            className={`flex flex-wrap items-center justify-between rounded-xl px-4 py-3 text-xs font-semibold ${
              isBalanced
                ? "bg-emerald-50 text-emerald-800"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            <span>Debit: {formatCurrency(totalDebit)}</span>
            <span>Kredit: {formatCurrency(totalCredit)}</span>
            <span>{isBalanced ? "Seimbang ✓" : "Belum seimbang"}</span>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSheetOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={saving || !isBalanced}>
              {saving ? "Memposting..." : "Posting Jurnal"}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
