"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";

interface ScheduleRow {
  id: string;
  title: string;
  frequency: "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
  nextRunDate: string;
  lastRunDate: string | null;
  endDate: string | null;
  autoIssue: boolean;
  isActive: boolean;
  contact: { name: string; companyName: string | null };
}

const FREQ_LABEL: Record<ScheduleRow["frequency"], string> = {
  WEEKLY: "Mingguan",
  MONTHLY: "Bulanan",
  QUARTERLY: "Per 3 Bulan",
  YEARLY: "Tahunan",
};

export function RecurringClient({
  initialSchedules,
  contacts,
}: {
  initialSchedules: ScheduleRow[];
  contacts: Array<{ id: string; name: string; companyName: string | null }>;
}) {
  const [schedules, setSchedules] = React.useState(initialSchedules);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const [form, setForm] = React.useState({
    title: "",
    contactId: contacts[0]?.id || "",
    frequency: "MONTHLY" as ScheduleRow["frequency"],
    nextRunDate: new Date().toISOString().slice(0, 10),
    endDate: "",
    autoIssue: true,
    paymentTermDays: "14",
    itemName: "",
    quantity: "1",
    unit: "bulan",
    unitPrice: "",
  });

  const reload = async () => {
    const res = await fetch("/api/v1/recurring-invoices");
    const json = await res.json();
    if (json.ok) {
      setSchedules(
        json.data.map((s: Record<string, unknown>) => ({
          ...(s as unknown as ScheduleRow),
          nextRunDate: String(s.nextRunDate).slice(0, 10),
          lastRunDate: s.lastRunDate ? String(s.lastRunDate).slice(0, 10) : null,
          endDate: s.endDate ? String(s.endDate).slice(0, 10) : null,
        }))
      );
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await fetch("/api/v1/recurring-invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: form.title,
        contactId: form.contactId,
        frequency: form.frequency,
        nextRunDate: form.nextRunDate,
        endDate: form.endDate || null,
        autoIssue: form.autoIssue,
        paymentTermDays: Number(form.paymentTermDays || 14),
        items: [
          {
            itemName: form.itemName,
            quantity: form.quantity,
            unit: form.unit,
            unitPrice: form.unitPrice,
            discountAmount: "0",
          },
        ],
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal membuat jadwal.");
      return;
    }
    setSheetOpen(false);
    await reload();
  };

  const handleToggle = async (s: ScheduleRow) => {
    await fetch(`/api/v1/recurring-invoices/${s.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !s.isActive }),
    });
    await reload();
  };

  const handleDelete = async (s: ScheduleRow) => {
    if (!confirm(`Hapus jadwal "${s.title}"?`)) return;
    await fetch(`/api/v1/recurring-invoices/${s.id}`, { method: "DELETE" });
    await reload();
  };

  const handleRunDue = async () => {
    setRunning(true);
    setNotice(null);
    const res = await fetch("/api/v1/recurring-invoices/run", { method: "POST" });
    const json = await res.json();
    setRunning(false);
    if (!res.ok || !json.ok) {
      setNotice(json.error?.message || "Gagal menjalankan jadwal.");
      return;
    }
    setNotice(
      json.data.generatedCount > 0
        ? `Berhasil menerbitkan ${json.data.generatedCount} invoice dari jadwal jatuh tempo.`
        : "Tidak ada jadwal berulang yang jatuh tempo hari ini."
    );
    await reload();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Link href="/invoices">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4.5 w-4.5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Invoice Berulang (Recurring)
            </h1>
            <p className="text-xs text-slate-500">
              Otomatisasi tagihan retainer, sewa, atau langganan klien.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleRunDue} disabled={running}>
            <RefreshCw className={`h-4 w-4 ${running ? "animate-spin" : ""}`} />
            Jalankan Jatuh Tempo
          </Button>
          <Button size="sm" onClick={() => { setError(null); setSheetOpen(true); }}>
            <Plus className="h-4 w-4" />
            Buat Jadwal
          </Button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm text-teal-800">
          {notice}
        </div>
      )}

      {schedules.length === 0 ? (
        <Card className="p-10 text-center text-sm text-slate-500">
          Belum ada jadwal invoice berulang.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {schedules.map((s) => (
            <Card key={s.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">{s.title}</p>
                  <p className="text-xs text-slate-500">
                    {s.contact.companyName || s.contact.name} · {FREQ_LABEL[s.frequency]}
                  </p>
                </div>
                <Badge variant={s.isActive ? "success" : "neutral"}>
                  {s.isActive ? "Aktif" : "Dijeda"}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                <span>Berikutnya: <strong>{s.nextRunDate}</strong></span>
                {s.lastRunDate && <span>Terakhir: {s.lastRunDate}</span>}
                <span>{s.autoIssue ? "Terbit Otomatis" : "Simpan sebagai Draf"}</span>
              </div>
              <div className="flex justify-end gap-1 border-t border-slate-100 pt-2">
                <Button variant="ghost" size="sm" onClick={() => handleToggle(s)}>
                  {s.isActive ? (
                    <>
                      <Pause className="h-3.5 w-3.5" /> Jeda
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" /> Aktifkan
                    </>
                  )}
                </Button>
                <Button variant="ghost" size="icon" onClick={() => handleDelete(s)}>
                  <Trash2 className="h-4 w-4 text-rose-500" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Buat Jadwal Invoice Berulang">
        <form onSubmit={handleCreate} className="max-h-[75vh] space-y-3.5 overflow-y-auto pr-1">
          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
          )}
          <Input
            label="Nama Jadwal *"
            placeholder="Contoh: Retainer Social Media PT ABC"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            required
          />
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Pelanggan *</label>
            <select
              value={form.contactId}
              onChange={(e) => setForm({ ...form, contactId: e.target.value })}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              required
            >
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName ? `${c.companyName} (${c.name})` : c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Frekuensi</label>
              <select
                value={form.frequency}
                onChange={(e) =>
                  setForm({ ...form, frequency: e.target.value as ScheduleRow["frequency"] })
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="WEEKLY">Mingguan</option>
                <option value="MONTHLY">Bulanan</option>
                <option value="QUARTERLY">Per 3 Bulan</option>
                <option value="YEARLY">Tahunan</option>
              </select>
            </div>
            <Input
              label="Tanggal Mulai *"
              type="date"
              value={form.nextRunDate}
              onChange={(e) => setForm({ ...form, nextRunDate: e.target.value })}
              required
            />
          </div>
          <Input
            label="Nama Item Tagihan *"
            placeholder="Contoh: Jasa Maintenance Bulanan"
            value={form.itemName}
            onChange={(e) => setForm({ ...form, itemName: e.target.value })}
            required
          />
          <div className="grid grid-cols-3 gap-2.5">
            <Input
              label="Qty"
              type="number"
              min="0.01"
              step="any"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            />
            <Input
              label="Satuan"
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
            />
            <Input
              label="Harga *"
              type="number"
              min="1"
              step="0.01"
              value={form.unitPrice}
              onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
              required
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.autoIssue}
              onChange={(e) => setForm({ ...form, autoIssue: e.target.checked })}
              className="rounded border-slate-300 text-teal-700"
            />
            Langsung terbitkan &amp; posting jurnal saat dijalankan
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSheetOpen(false)}>Batal</Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan Jadwal"}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
