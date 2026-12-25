"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  Camera,
  CheckCircle2,
  Paperclip,
  Plus,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { formatCurrency } from "@/lib/utils";

interface ExpenseItem {
  id: string;
  expenseNo: string;
  expenseDate: string;
  dueDate: string | null;
  totalAmount: string;
  paidAmount: string;
  balanceDue: string;
  paymentStatus: "PAID" | "UNPAID" | "PARTIAL" | "VOID";
  description: string;
  receiptUrl: string | null;
  expenseAccount: { id: string; code: string; name: string };
  financialAccount: { id: string; name: string } | null;
  contact: { id: string; name: string; companyName: string | null } | null;
}

interface SimpleOpt {
  id: string;
  name: string;
  code?: string;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

const STATUS_BADGE: Record<ExpenseItem["paymentStatus"], "success" | "warning" | "info" | "danger"> = {
  PAID: "success",
  UNPAID: "warning",
  PARTIAL: "info",
  VOID: "danger",
};

export function ExpensesClient({
  initialExpenses,
  expenseAccounts,
  wallets,
  contacts,
  taxRates,
}: {
  initialExpenses: ExpenseItem[];
  expenseAccounts: SimpleOpt[];
  wallets: SimpleOpt[];
  contacts: SimpleOpt[];
  taxRates: Array<{ id: string; name: string; rate: string }>;
}) {
  const searchParams = useSearchParams();
  const [expenses, setExpenses] = React.useState(initialExpenses);
  const [filterStatus, setFilterStatus] = React.useState("ALL");
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [payExpense, setPayExpense] = React.useState<ExpenseItem | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [ocrNotice, setOcrNotice] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [form, setForm] = React.useState({
    expenseDate: todayISO(),
    dueDate: "",
    contactId: "",
    expenseAccountId: expenseAccounts[0]?.id || "",
    financialAccountId: wallets[0]?.id || "",
    taxRateId: "",
    amount: "",
    paymentStatus: "PAID" as "PAID" | "UNPAID",
    description: "",
    receiptUrl: "",
  });

  const [payForm, setPayForm] = React.useState({
    financialAccountId: wallets[0]?.id || "",
    paymentDate: todayISO(),
    amount: "",
    method: "BANK_TRANSFER",
    referenceNo: "",
  });

  React.useEffect(() => {
    if (searchParams.get("action") === "new") {
      setSheetOpen(true);
    }
  }, [searchParams]);

  const reload = async () => {
    const res = await fetch("/api/v1/expenses");
    const json = await res.json();
    if (json.ok) {
      setExpenses(
        json.data.map((e: Record<string, unknown>) => ({
          ...e,
          expenseDate: String(e.expenseDate).slice(0, 10),
          dueDate: e.dueDate ? String(e.dueDate).slice(0, 10) : null,
          totalAmount: String(e.totalAmount),
          paidAmount: String(e.paidAmount),
          balanceDue: String(e.balanceDue),
        }))
      );
    }
  };

  const handleUploadReceipt = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "receipts");
      const res = await fetch("/api/v1/uploads", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Gagal mengunggah struk.");
        return;
      }
      setForm((prev) => ({ ...prev, receiptUrl: json.data.publicUrl }));
      // Auto-scan OCR (AI Gemini bila dikonfigurasi, fallback ke smart parser)
      if (file.type.startsWith("image/")) {
        const scanFd = new FormData();
        scanFd.append("file", file);
        const scanRes = await fetch("/api/v1/expenses/scan-receipt", {
          method: "POST",
          body: scanFd,
        });
        const scanJson = await scanRes.json();
        if (scanRes.ok && scanJson.ok && scanJson.data) {
          const d = scanJson.data;
          setForm((prev) => ({
            ...prev,
            expenseDate: d.expenseDate || prev.expenseDate,
            amount: d.amount ? String(Number(d.amount)) : prev.amount,
            description: d.description && d.amount ? d.description : prev.description,
          }));
          setOcrNotice(
            d.source === "GEMINI_AI"
              ? "Struk berhasil dipindai AI! Silakan cek kembali nominal & tanggal."
              : "Foto tersimpan. Aktifkan GEMINI_API_KEY untuk ekstraksi foto otomatis, atau tempel teks struk di bawah."
          );
        }
      }
    } catch {
      setError("Gagal mengunggah foto.");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          contactId: form.contactId || null,
          taxRateId: form.taxRateId || null,
          financialAccountId: form.paymentStatus === "PAID" ? form.financialAccountId : null,
          dueDate: form.paymentStatus === "UNPAID" ? form.dueDate || null : null,
          receiptUrl: form.receiptUrl || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Gagal mencatat biaya.");
        return;
      }
      setSheetOpen(false);
      setForm((prev) => ({ ...prev, amount: "", description: "", receiptUrl: "" }));
      await reload();
    } catch {
      setError("Koneksi gagal.");
    } finally {
      setSaving(false);
    }
  };

  const openPaySheet = (exp: ExpenseItem) => {
    setError(null);
    setPayExpense(exp);
    setPayForm({
      financialAccountId: wallets[0]?.id || "",
      paymentDate: todayISO(),
      amount: String(Number(exp.balanceDue)),
      method: "BANK_TRANSFER",
      referenceNo: "",
    });
  };

  const handlePayExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payExpense) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          direction: "OUT",
          contactId: payExpense.contact?.id || null,
          financialAccountId: payForm.financialAccountId,
          paymentDate: payForm.paymentDate,
          amount: payForm.amount,
          withholdingTaxAmount: "0",
          method: payForm.method,
          referenceNo: payForm.referenceNo,
          allocations: [{ expenseId: payExpense.id, allocatedAmount: payForm.amount }],
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Gagal melunasi utang biaya.");
        return;
      }
      setPayExpense(null);
      await reload();
    } catch {
      setError("Koneksi gagal.");
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async (exp: ExpenseItem) => {
    const reason = prompt(`Alasan membatalkan (VOID) ${exp.expenseNo}:`);
    if (!reason || reason.trim().length < 3) return;
    const res = await fetch(`/api/v1/expenses/${exp.id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      alert(json.error?.message || "Gagal membatalkan biaya.");
      return;
    }
    await reload();
  };

  const filtered = expenses.filter(
    (e) => filterStatus === "ALL" || e.paymentStatus === filterStatus
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Biaya &amp; Utang Usaha
          </h1>
          <p className="text-sm text-slate-500">
            Catat pengeluaran operasional, lampirkan foto struk kamera, &amp; lacak utang supplier.
          </p>
        </div>
        <Button
          onClick={() => {
            setError(null);
            setSheetOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Catat Biaya
        </Button>
      </div>

      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {[
          ["ALL", "Semua"],
          ["PAID", "Lunas"],
          ["UNPAID", "Belum Dibayar (Utang)"],
          ["PARTIAL", "Sebagian"],
          ["VOID", "Void"],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilterStatus(k)}
            className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              filterStatus === k
                ? "bg-teal-700 text-white"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Belum ada biaya tercatat
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Klik Catat Biaya atau gunakan tombol + di HP untuk memotret struk.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((exp) => (
              <div
                key={exp.id}
                className={`flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 ${
                  exp.paymentStatus === "VOID" ? "bg-slate-50 opacity-60" : ""
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className={`text-sm font-semibold text-slate-900 ${exp.paymentStatus === "VOID" ? "line-through" : ""}`}>
                      {exp.description}
                    </p>
                    <Badge variant={STATUS_BADGE[exp.paymentStatus]}>
                      {exp.paymentStatus}
                    </Badge>
                    {exp.receiptUrl && (
                      <a
                        href={exp.receiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-teal-700 hover:underline"
                      >
                        <Paperclip className="h-3 w-3" />
                        Struk
                      </a>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {exp.expenseDate} · {exp.expenseNo} · {exp.expenseAccount.name}
                    {exp.contact ? ` · ${exp.contact.companyName || exp.contact.name}` : ""}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 sm:justify-end">
                  <div className="text-left sm:text-right">
                    <p className="text-sm font-bold tabular-nums text-slate-900">
                      {formatCurrency(exp.totalAmount)}
                    </p>
                    {Number(exp.balanceDue) > 0 && exp.paymentStatus !== "VOID" && (
                      <p className="text-[11px] font-medium text-amber-700">
                        Sisa: {formatCurrency(exp.balanceDue)}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {(exp.paymentStatus === "UNPAID" || exp.paymentStatus === "PARTIAL") && (
                      <Button size="sm" variant="outline" onClick={() => openPaySheet(exp)}>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Bayar
                      </Button>
                    )}
                    {exp.paymentStatus !== "VOID" && (
                      <Button variant="ghost" size="icon" onClick={() => handleVoid(exp)}>
                        <RotateCcw className="h-4 w-4 text-slate-400 hover:text-rose-600" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Create Expense Sheet */}
      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Catat Biaya Operasional">
        <form onSubmit={handleSave} className="max-h-[75vh] space-y-3.5 overflow-y-auto pr-1">
          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
          )}

          {/* Camera Receipt Upload */}
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-teal-300 bg-teal-50/40 px-4 py-3 text-xs font-semibold text-teal-800 hover:bg-teal-50">
            <Camera className="h-4 w-4" />
            {uploading
              ? "Mengunggah struk..."
              : form.receiptUrl
                ? "Foto struk terunggah (ketuk untuk ganti)"
                : "Foto Struk / Unggah Nota (Opsional)"}
            <input
              type="file"
              accept="image/*,application/pdf"
              capture="environment"
              className="hidden"
              onChange={(e) => handleUploadReceipt(e.target.files?.[0])}
            />
          </label>

          {ocrNotice && (
            <div className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-[11px] text-teal-800">
              {ocrNotice}
            </div>
          )}

          <button
            type="button"
            onClick={async () => {
              const rawText = prompt("Tempel teks struk / e-receipt untuk diisi otomatis:");
              if (!rawText || rawText.trim().length < 3) return;
              const res = await fetch("/api/v1/expenses/scan-receipt", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ rawText }),
              });
              const json = await res.json();
              if (res.ok && json.ok && json.data) {
                const d = json.data;
                setForm((prev) => ({
                  ...prev,
                  expenseDate: d.expenseDate || prev.expenseDate,
                  amount: d.amount ? String(Number(d.amount)) : prev.amount,
                  description: d.description || prev.description,
                }));
                setOcrNotice(`Berhasil mengekstrak draf dari teks (${d.source}).`);
              }
            }}
            className="w-full text-center text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
          >
            Atau ekstrak otomatis dari teks struk / e-receipt
          </button>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Tanggal Biaya *"
              type="date"
              value={form.expenseDate}
              onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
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

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Kategori Beban *</label>
            <select
              value={form.expenseAccountId}
              onChange={(e) => setForm({ ...form, expenseAccountId: e.target.value })}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              required
            >
              {expenseAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Keterangan *"
            placeholder="Contoh: Bayar listrik kantor bulan Desember"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Status Pembayaran</label>
              <select
                value={form.paymentStatus}
                onChange={(e) =>
                  setForm({ ...form, paymentStatus: e.target.value as "PAID" | "UNPAID" })
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="PAID">Sudah Dibayar (Lunas)</option>
                <option value="UNPAID">Belum Dibayar (Utang)</option>
              </select>
            </div>
            {form.paymentStatus === "PAID" ? (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Dibayar Dari *</label>
                <select
                  value={form.financialAccountId}
                  onChange={(e) => setForm({ ...form, financialAccountId: e.target.value })}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  required
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <Input
                label="Jatuh Tempo"
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Supplier (Opsional)</label>
              <select
                value={form.contactId}
                onChange={(e) => setForm({ ...form, contactId: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">Tanpa supplier</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">PPN Masukan</label>
              <select
                value={form.taxRateId}
                onChange={(e) => setForm({ ...form, taxRateId: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">Tanpa pajak</option>
                {taxRates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSheetOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={saving || uploading}>
              {saving ? "Menyimpan..." : "Simpan Biaya"}
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Pay Unpaid Expense Sheet */}
      <Sheet
        open={Boolean(payExpense)}
        onClose={() => setPayExpense(null)}
        title={`Bayar Utang ${payExpense?.expenseNo || ""}`}
      >
        <form onSubmit={handlePayExpense} className="space-y-3.5">
          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
          )}
          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            <p className="font-semibold text-slate-900">{payExpense?.description}</p>
            <p className="mt-0.5">
              Sisa utang:{" "}
              <span className="font-bold text-slate-900">
                {formatCurrency(payExpense?.balanceDue || 0)}
              </span>
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Tanggal Bayar *"
              type="date"
              value={payForm.paymentDate}
              onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })}
              required
            />
            <Input
              label="Nominal Bayar *"
              type="number"
              min="1"
              step="0.01"
              value={payForm.amount}
              onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
              required
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Bayar Dari *</label>
            <select
              value={payForm.financialAccountId}
              onChange={(e) => setPayForm({ ...payForm, financialAccountId: e.target.value })}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              required
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <Input
            label="No. Referensi (Opsional)"
            value={payForm.referenceNo}
            onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPayExpense(null)}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Memproses..." : "Catat Pelunasan"}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
