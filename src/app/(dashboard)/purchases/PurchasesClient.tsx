"use client";

import * as React from "react";
import {
  CheckCircle2,
  Download,
  Plus,
  RotateCcw,
  Send,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { formatCurrency } from "@/lib/utils";

interface PoRow {
  id: string;
  poNo: string;
  orderDate: string;
  expectedDate: string | null;
  status: "DRAFT" | "SENT" | "RECEIVED" | "VOID";
  totalAmount: string;
  contact: { name: string; companyName: string | null };
  itemCount: number;
}

interface ProductOpt {
  id: string;
  name: string;
  unit: string;
  buyPrice: string;
}

interface TaxOpt {
  id: string;
  name: string;
}

const BADGE_VARIANT: Record<PoRow["status"], "neutral" | "info" | "success" | "danger"> = {
  DRAFT: "neutral",
  SENT: "info",
  RECEIVED: "success",
  VOID: "danger",
};

export function PurchasesClient({
  initialPos,
  suppliers,
  products,
  taxes,
}: {
  initialPos: PoRow[];
  suppliers: Array<{ id: string; name: string; companyName: string | null }>;
  products: ProductOpt[];
  taxes: TaxOpt[];
}) {
  const [pos] = React.useState(initialPos);
  const [tab, setTab] = React.useState("ALL");
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [contactId, setContactId] = React.useState(suppliers[0]?.id || "");
  const [orderDate, setOrderDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [expectedDate, setExpectedDate] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [items, setItems] = React.useState([
    { productId: "", itemName: "", quantity: "1", unit: "pcs", unitPrice: "", taxRateId: "" },
  ]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await fetch("/api/v1/purchase-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contactId,
        orderDate,
        expectedDate: expectedDate || null,
        notes,
        items,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal membuat PO.");
      return;
    }
    window.location.reload();
  };

  const handleAction = async (id: string, action: "send" | "receive") => {
    if (
      action === "receive" &&
      !confirm("Terima barang PO ini? Stok akan bertambah & tagihan utang supplier otomatis tercatat.")
    ) {
      return;
    }
    const res = await fetch(`/api/v1/purchase-orders/${id}/${action}`, { method: "POST" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      alert(json.error?.message || "Operasi gagal.");
      return;
    }
    window.location.reload();
  };

  const handleVoid = async (po: PoRow) => {
    const reason = prompt(`Alasan membatalkan ${po.poNo}:`);
    if (!reason || reason.trim().length < 3) return;
    const res = await fetch(`/api/v1/purchase-orders/${po.id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      alert(json.error?.message || "Gagal membatalkan PO.");
      return;
    }
    window.location.reload();
  };

  const filtered = pos.filter((p) => tab === "ALL" || p.status === tab);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Pembelian (Purchase Order)
          </h1>
          <p className="text-sm text-slate-500">
            Buat PO ke supplier, lalu terima barang untuk menambah stok &amp; mencatat utang otomatis.
          </p>
        </div>
        <Button onClick={() => { setError(null); setSheetOpen(true); }} disabled={suppliers.length === 0}>
          <Plus className="h-4 w-4" />
          Buat PO
        </Button>
      </div>

      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {["ALL", "DRAFT", "SENT", "RECEIVED", "VOID"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === k ? "bg-teal-700 text-white" : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            {k === "ALL" ? "Semua" : k}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">
            {suppliers.length === 0
              ? "Tambahkan kontak bertipe Supplier terlebih dahulu di menu Kontak."
              : "Belum ada Purchase Order."}
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((po) => (
              <div key={po.id} className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{po.poNo}</span>
                    <Badge variant={BADGE_VARIANT[po.status]}>{po.status}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {po.contact.companyName || po.contact.name} · {po.orderDate} · {po.itemCount} item
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <span className="mr-2 whitespace-nowrap text-sm font-bold tabular-nums text-slate-900">
                    {formatCurrency(po.totalAmount)}
                  </span>
                  <a href={`/api/v1/purchase-orders/${po.id}/pdf`} target="_blank" rel="noreferrer">
                    <Button variant="outline" size="sm">
                      <Download className="h-3.5 w-3.5" /> PDF
                    </Button>
                  </a>
                  {po.status === "DRAFT" && (
                    <Button variant="outline" size="sm" onClick={() => handleAction(po.id, "send")}>
                      <Send className="h-3.5 w-3.5" /> Kirim
                    </Button>
                  )}
                  {(po.status === "DRAFT" || po.status === "SENT") && (
                    <>
                      <Button size="sm" onClick={() => handleAction(po.id, "receive")}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Terima Barang
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => handleVoid(po)}>
                        <RotateCcw className="h-4 w-4 text-rose-500" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Buat Purchase Order" className="max-w-2xl">
        <form onSubmit={handleSave} className="max-h-[75vh] space-y-3.5 overflow-y-auto pr-1">
          {error && <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Supplier *</label>
            <select
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              required
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.companyName ? `${s.companyName} (${s.name})` : s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Tanggal Order *" type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} required />
            <Input label="Estimasi Terima" type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
          </div>

          <div className="space-y-2.5">
            {items.map((it, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={it.productId}
                    onChange={(e) => {
                      const prod = products.find((p) => p.id === e.target.value);
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? prod
                              ? { ...row, productId: prod.id, itemName: prod.name, unit: prod.unit, unitPrice: String(Number(prod.buyPrice)) }
                              : { ...row, productId: "" }
                            : row
                        )
                      );
                    }}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                  >
                    <option value="">Pilih dari katalog barang...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  {items.length > 1 && (
                    <button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}>
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </button>
                  )}
                </div>
                <Input
                  placeholder="Nama barang *"
                  value={it.itemName}
                  onChange={(e) => setItems((p) => p.map((r, i) => (i === idx ? { ...r, itemName: e.target.value } : r)))}
                  required
                />
                <div className="grid grid-cols-4 gap-2">
                  <Input label="Qty" type="number" min="0.01" step="any" value={it.quantity} onChange={(e) => setItems((p) => p.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))} />
                  <Input label="Satuan" value={it.unit} onChange={(e) => setItems((p) => p.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r)))} />
                  <Input label="Harga Beli" type="number" min="0" step="0.01" value={it.unitPrice} onChange={(e) => setItems((p) => p.map((r, i) => (i === idx ? { ...r, unitPrice: e.target.value } : r)))} required />
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">PPN</label>
                    <select
                      value={it.taxRateId}
                      onChange={(e) => setItems((p) => p.map((r, i) => (i === idx ? { ...r, taxRateId: e.target.value } : r)))}
                      className="h-10 w-full rounded-xl border border-slate-300 bg-white px-2 text-xs"
                    >
                      <option value="">-</option>
                      {taxes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </div>
                </div>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={() => setItems((p) => [...p, { productId: "", itemName: "", quantity: "1", unit: "pcs", unitPrice: "", taxRateId: "" }])}>
              <Plus className="h-3.5 w-3.5" /> Tambah Baris
            </Button>
          </div>
          <Input label="Catatan (Opsional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSheetOpen(false)}>Batal</Button>
            <Button type="submit" disabled={saving}>{saving ? "Menyimpan..." : "Simpan PO"}</Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
