"use client";

import * as React from "react";
import { Edit2, Package, Plus, Search, Trash2, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { formatCurrency } from "@/lib/utils";

interface ProductItem {
  id: string;
  type: "SERVICE" | "GOODS";
  sku: string | null;
  name: string;
  description: string | null;
  unit: string;
  sellPrice: string;
  buyPrice: string;
  trackInventory: boolean;
  defaultTaxRateId: string | null;
  defaultTaxRate: { id: string; name: string; rate: string } | null;
}

interface TaxOption {
  id: string;
  name: string;
  rate: string;
  taxType: string;
}

export function ProductsClient({
  initialProducts,
  taxRates,
}: {
  initialProducts: ProductItem[];
  taxRates: TaxOption[];
}) {
  const [products, setProducts] = React.useState(initialProducts);
  const [search, setSearch] = React.useState("");
  const [filterType, setFilterType] = React.useState("ALL");
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ProductItem | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [form, setForm] = React.useState({
    type: "SERVICE" as "SERVICE" | "GOODS",
    sku: "",
    name: "",
    description: "",
    unit: "pcs",
    sellPrice: "",
    buyPrice: "0",
    defaultTaxRateId: "",
  });

  const reload = async () => {
    const res = await fetch("/api/v1/products");
    const json = await res.json();
    if (json.ok) {
      setProducts(
        json.data.map((p: Record<string, unknown>) => ({
          ...p,
          sellPrice: String(p.sellPrice),
          buyPrice: String(p.buyPrice),
        }))
      );
    }
  };

  const openCreate = () => {
    setEditing(null);
    setError(null);
    setForm({
      type: "SERVICE",
      sku: "",
      name: "",
      description: "",
      unit: "paket",
      sellPrice: "",
      buyPrice: "0",
      defaultTaxRateId: "",
    });
    setSheetOpen(true);
  };

  const openEdit = (p: ProductItem) => {
    setEditing(p);
    setError(null);
    setForm({
      type: p.type,
      sku: p.sku || "",
      name: p.name,
      description: p.description || "",
      unit: p.unit,
      sellPrice: String(Number(p.sellPrice)),
      buyPrice: String(Number(p.buyPrice)),
      defaultTaxRateId: p.defaultTaxRateId || "",
    });
    setSheetOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = editing ? `/api/v1/products/${editing.id}` : "/api/v1/products";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          defaultTaxRateId: form.defaultTaxRateId || null,
          trackInventory: form.type === "GOODS",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Gagal menyimpan item.");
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

  const handleDelete = async (p: ProductItem) => {
    if (!confirm(`Nonaktifkan "${p.name}"?`)) return;
    const res = await fetch(`/api/v1/products/${p.id}`, { method: "DELETE" });
    if (res.ok) await reload();
  };

  const filtered = products.filter((p) => {
    if (filterType !== "ALL" && p.type !== filterType) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) || (p.sku || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Produk &amp; Jasa
          </h1>
          <p className="text-sm text-slate-500">
            Katalog item untuk mempercepat pembuatan invoice dan penawaran.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Tambah Item
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1.5">
          {[
            ["ALL", "Semua"],
            ["SERVICE", "Jasa"],
            ["GOODS", "Barang"],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilterType(k)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                filterType === k
                  ? "bg-teal-700 text-white"
                  : "border border-slate-200 bg-white text-slate-600"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            placeholder="Cari nama atau SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-semibold text-slate-700">
            Belum ada produk atau jasa
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Anda juga tetap bisa mengetik item bebas langsung saat membuat invoice.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <Card key={p.id} className="flex flex-col justify-between p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                      {p.type === "GOODS" ? (
                        <Package className="h-4.5 w-4.5" />
                      ) : (
                        <Wrench className="h-4.5 w-4.5" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">{p.name}</p>
                      <p className="text-xs text-slate-500">
                        {p.sku || (p.type === "GOODS" ? "Barang" : "Jasa")} · /{p.unit}
                      </p>
                    </div>
                  </div>
                  <Badge variant={p.type === "GOODS" ? "warning" : "info"}>
                    {p.type === "GOODS" ? "Barang" : "Jasa"}
                  </Badge>
                </div>
                {p.description && (
                  <p className="mt-2.5 line-clamp-2 text-xs text-slate-500">
                    {p.description}
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <div>
                  <p className="text-[11px] text-slate-400">Harga Jual</p>
                  <p className="text-sm font-bold tabular-nums text-slate-900">
                    {formatCurrency(p.sellPrice)}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" onClick={() => openEdit(p)}>
                    <Edit2 className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-rose-600 hover:bg-rose-50"
                    onClick={() => handleDelete(p)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? "Edit Produk / Jasa" : "Tambah Produk / Jasa"}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Jenis</label>
              <select
                value={form.type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    type: e.target.value as "SERVICE" | "GOODS",
                    unit: e.target.value === "SERVICE" ? "paket" : "pcs",
                  })
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="SERVICE">Jasa</option>
                <option value="GOODS">Barang</option>
              </select>
            </div>
            <Input
              label="Kode / SKU"
              placeholder="Opsional"
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
            />
          </div>
          <Input
            label="Nama Produk / Jasa *"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Harga Jual *"
              type="number"
              min="0"
              step="0.01"
              value={form.sellPrice}
              onChange={(e) => setForm({ ...form, sellPrice: e.target.value })}
              required
            />
            <Input
              label="Harga Beli / HPP"
              type="number"
              min="0"
              step="0.01"
              value={form.buyPrice}
              onChange={(e) => setForm({ ...form, buyPrice: e.target.value })}
            />
            <Input
              label="Satuan"
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Pajak Default (Opsional)
            </label>
            <select
              value={form.defaultTaxRateId}
              onChange={(e) => setForm({ ...form, defaultTaxRateId: e.target.value })}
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
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Deskripsi</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSheetOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan Item"}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
