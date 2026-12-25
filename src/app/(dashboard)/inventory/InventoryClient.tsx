"use client";

import * as React from "react";
import { AlertTriangle, Boxes, Plus } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { formatCurrency } from "@/lib/utils";

interface InventoryProduct {
  id: string;
  sku: string | null;
  name: string;
  unit: string;
  buyPrice: string;
  currentStock: string;
  minStock: string | null;
  trackInventory: boolean;
}

interface MovementRow {
  id: string;
  movementDate: string;
  type: string;
  quantityDelta: string;
  unitCost: string;
  totalCost: string;
  balanceAfter: string;
  referenceType: string;
  notes: string | null;
  product: { name: string; sku: string | null; unit: string };
}

export function InventoryClient({
  initialProducts,
  initialMovements,
}: {
  initialProducts: InventoryProduct[];
  initialMovements: MovementRow[];
}) {
  const [products] = React.useState(initialProducts);
  const [movements] = React.useState(initialMovements);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [form, setForm] = React.useState({
    productId: initialProducts[0]?.id || "",
    movementDate: new Date().toISOString().slice(0, 10),
    type: "ADJUSTMENT_IN" as "ADJUSTMENT_IN" | "ADJUSTMENT_OUT",
    quantity: "",
    unitCost: "",
    notes: "",
  });

  const totalValue = products.reduce(
    (sum, p) => sum + Number(p.currentStock) * Number(p.buyPrice),
    0
  );
  const lowStockCount = products.filter(
    (p) => p.minStock !== null && Number(p.currentStock) <= Number(p.minStock)
  ).length;

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await fetch("/api/v1/inventory/adjust", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal menyimpan penyesuaian stok.");
      return;
    }
    window.location.reload();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Inventori &amp; Kartu Stok
          </h1>
          <p className="text-sm text-slate-500">
            Pantau stok barang, nilai persediaan, HPP rata-rata tertimbang, dan mutasi stok.
          </p>
        </div>
        <Button
          onClick={() => {
            setError(null);
            setSheetOpen(true);
          }}
          disabled={products.length === 0}
        >
          <Plus className="h-4 w-4" />
          Penyesuaian / Stok Awal
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Produk Barang</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{products.length} SKU</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Nilai Persediaan</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-teal-800">
              {formatCurrency(totalValue)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Stok Menipis</p>
            <p className="mt-2 flex items-center gap-2 text-2xl font-bold text-slate-900">
              {lowStockCount}
              {lowStockCount > 0 && <AlertTriangle className="h-5 w-5 text-amber-500" />}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Product Stock List */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3.5 text-sm font-bold text-slate-900">
          Daftar Stok Barang (GOODS)
        </div>
        {products.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            <Boxes className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            Belum ada produk bertipe <strong>Barang (GOODS)</strong>. Tambahkan di menu{" "}
            <a href="/products" className="font-semibold text-teal-700 hover:underline">
              Produk &amp; Jasa
            </a>
            .
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-2.5">Produk</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Stok</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">HPP Rata-rata</th>
                  <th className="px-5 py-2.5 text-right whitespace-nowrap">Nilai Stok</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => {
                  const val = Number(p.currentStock) * Number(p.buyPrice);
                  const low = p.minStock !== null && Number(p.currentStock) <= Number(p.minStock);
                  return (
                    <tr key={p.id}>
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-900">{p.name}</p>
                        <p className="text-slate-400">{p.sku || "-"}</p>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap font-bold tabular-nums">
                        {Number(p.currentStock)} {p.unit}{" "}
                        {low && <Badge variant="warning">Tipis</Badge>}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums text-slate-700">
                        {formatCurrency(p.buyPrice)}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap font-semibold tabular-nums text-slate-900">
                        {formatCurrency(val)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Stock Movement Ledger */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3.5 text-sm font-bold text-slate-900">
          Kartu Stok (Riwayat Mutasi)
        </div>
        {movements.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-400">
            Belum ada pergerakan stok tercatat.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {movements.map((mv) => {
              const delta = Number(mv.quantityDelta);
              return (
                <div key={mv.id} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{mv.product.name}</span>
                      <Badge variant={delta >= 0 ? "success" : "warning"}>{mv.type}</Badge>
                    </div>
                    <p className="mt-0.5 text-slate-500">
                      {mv.movementDate} · {mv.notes || mv.referenceType}
                    </p>
                  </div>
                  <div className="shrink-0 whitespace-nowrap text-right">
                    <p className={`font-bold tabular-nums ${delta >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                      {delta >= 0 ? "+" : ""}
                      {delta} {mv.product.unit}
                    </p>
                    <p className="text-slate-400">
                      Saldo: {Number(mv.balanceAfter)} {mv.product.unit}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Penyesuaian / Stok Awal">
        <form onSubmit={handleAdjust} className="space-y-3.5">
          {error && <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Produk *</label>
            <select
              value={form.productId}
              onChange={(e) => setForm({ ...form, productId: e.target.value })}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              required
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Stok: {Number(p.currentStock)} {p.unit})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Tipe</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as "ADJUSTMENT_IN" | "ADJUSTMENT_OUT" })}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="ADJUSTMENT_IN">Stok Masuk / Awal (+)</option>
                <option value="ADJUSTMENT_OUT">Stok Keluar / Rusak (-)</option>
              </select>
            </div>
            <Input
              label="Tanggal *"
              type="date"
              value={form.movementDate}
              onChange={(e) => setForm({ ...form, movementDate: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Kuantitas *"
              type="number"
              min="0.01"
              step="any"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              required
            />
            {form.type === "ADJUSTMENT_IN" && (
              <Input
                label="Harga Pokok / Unit"
                type="number"
                min="0"
                step="0.01"
                value={form.unitCost}
                onChange={(e) => setForm({ ...form, unitCost: e.target.value })}
              />
            )}
          </div>
          <Input
            label="Catatan *"
            placeholder="Contoh: Stok awal opname Desember"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSheetOpen(false)}>Batal</Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan Mutasi"}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
