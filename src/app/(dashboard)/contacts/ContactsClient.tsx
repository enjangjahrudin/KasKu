"use client";

import * as React from "react";
import {
  Building2,
  Edit2,
  Mail,
  MessageCircle,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";

interface ContactItem {
  id: string;
  type: "CUSTOMER" | "SUPPLIER" | "BOTH";
  name: string;
  companyName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  npwp: string | null;
  paymentTermDays: number;
  notes: string | null;
}

const TYPE_LABEL: Record<ContactItem["type"], string> = {
  CUSTOMER: "Pelanggan",
  SUPPLIER: "Supplier",
  BOTH: "Pelanggan & Supplier",
};

const TYPE_BADGE: Record<ContactItem["type"], "info" | "warning" | "neutral"> = {
  CUSTOMER: "info",
  SUPPLIER: "warning",
  BOTH: "neutral",
};

export function ContactsClient({
  initialContacts,
}: {
  initialContacts: ContactItem[];
}) {
  const [contacts, setContacts] = React.useState(initialContacts);
  const [filterType, setFilterType] = React.useState<string>("ALL");
  const [search, setSearch] = React.useState("");
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ContactItem | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [form, setForm] = React.useState({
    type: "CUSTOMER" as ContactItem["type"],
    name: "",
    companyName: "",
    phone: "",
    email: "",
    address: "",
    npwp: "",
    paymentTermDays: "14",
    notes: "",
  });

  const reload = async () => {
    const res = await fetch("/api/v1/contacts");
    const json = await res.json();
    if (json.ok) setContacts(json.data);
  };

  const openCreate = () => {
    setEditing(null);
    setError(null);
    setForm({
      type: "CUSTOMER",
      name: "",
      companyName: "",
      phone: "",
      email: "",
      address: "",
      npwp: "",
      paymentTermDays: "14",
      notes: "",
    });
    setSheetOpen(true);
  };

  const openEdit = (c: ContactItem) => {
    setEditing(c);
    setError(null);
    setForm({
      type: c.type,
      name: c.name,
      companyName: c.companyName || "",
      phone: c.phone || "",
      email: c.email || "",
      address: c.address || "",
      npwp: c.npwp || "",
      paymentTermDays: String(c.paymentTermDays),
      notes: c.notes || "",
    });
    setSheetOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = editing ? `/api/v1/contacts/${editing.id}` : "/api/v1/contacts";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          paymentTermDays: Number(form.paymentTermDays || 14),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Gagal menyimpan kontak.");
        return;
      }
      setSheetOpen(false);
      await reload();
    } catch {
      setError("Koneksi gagal.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: ContactItem) => {
    if (!confirm(`Nonaktifkan kontak "${c.name}"? Riwayat transaksi tetap aman.`)) return;
    const res = await fetch(`/api/v1/contacts/${c.id}`, { method: "DELETE" });
    if (res.ok) await reload();
  };

  const filtered = contacts.filter((c) => {
    if (filterType !== "ALL" && c.type !== filterType && c.type !== "BOTH") {
      return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.companyName || "").toLowerCase().includes(q) ||
      (c.phone || "").toLowerCase().includes(q) ||
      (c.email || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Kontak
          </h1>
          <p className="text-sm text-slate-500">
            Kelola pelanggan dan supplier untuk penagihan &amp; pencatatan biaya.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Tambah Kontak
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {[
            ["ALL", "Semua"],
            ["CUSTOMER", "Pelanggan"],
            ["SUPPLIER", "Supplier"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterType(key)}
              className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                filterType === key
                  ? "bg-teal-700 text-white"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            placeholder="Cari nama, usaha, WA..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-semibold text-slate-700">
            Belum ada kontak ditemukan
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Tambahkan pelanggan atau supplier pertama Anda untuk mulai membuat invoice.
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Nama / Perusahaan</th>
                  <th className="px-4 py-3">Tipe</th>
                  <th className="px-4 py-3">Kontak</th>
                  <th className="px-4 py-3">Termin</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{c.name}</p>
                      {c.companyName && (
                        <p className="flex items-center gap-1 text-xs text-slate-500">
                          <Building2 className="h-3 w-3" />
                          {c.companyName}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={TYPE_BADGE[c.type]}>
                        {TYPE_LABEL[c.type]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {c.phone && (
                        <a
                          href={`https://wa.me/${c.phone}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />+{c.phone}
                        </a>
                      )}
                      {c.email && (
                        <p className="mt-0.5 flex items-center gap-1 text-slate-500">
                          <Mail className="h-3 w-3" />
                          {c.email}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      Net {c.paymentTermDays} hari
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(c)}>
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-rose-600 hover:bg-rose-50"
                          onClick={() => handleDelete(c)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-slate-100 md:hidden">
            {filtered.map((c) => (
              <div key={c.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{c.name}</p>
                    {c.companyName && (
                      <p className="text-xs text-slate-500">{c.companyName}</p>
                    )}
                    <div className="mt-1.5 flex items-center gap-2">
                      <Badge variant={TYPE_BADGE[c.type]}>{TYPE_LABEL[c.type]}</Badge>
                      <span className="text-xs text-slate-400">Net {c.paymentTermDays} hr</span>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    {c.phone && (
                      <a
                        href={`https://wa.me/${c.phone}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? "Edit Kontak" : "Tambah Kontak Baru"}
      >
        <form onSubmit={handleSave} className="max-h-[75vh] space-y-3.5 overflow-y-auto pr-1">
          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Tipe Kontak</label>
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as ContactItem["type"] })}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="CUSTOMER">Pelanggan (Customer)</option>
              <option value="SUPPLIER">Supplier / Vendor</option>
              <option value="BOTH">Keduanya</option>
            </select>
          </div>
          <Input
            label="Nama Kontak *"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
          <Input
            label="Nama Perusahaan / Usaha"
            value={form.companyName}
            onChange={(e) => setForm({ ...form, companyName: e.target.value })}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="No. WhatsApp"
              placeholder="0812xxxxxxxx"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="NPWP (Opsional)"
              value={form.npwp}
              onChange={(e) => setForm({ ...form, npwp: e.target.value })}
            />
            <Input
              label="Default Termin (Hari)"
              type="number"
              min="0"
              max="365"
              value={form.paymentTermDays}
              onChange={(e) => setForm({ ...form, paymentTermDays: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Alamat</label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSheetOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan Kontak"}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
