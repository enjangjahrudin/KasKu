"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Download,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";

interface DeliveryRow {
  id: string;
  deliveryNo: string;
  deliveryDate: string;
  status: "DRAFT" | "DELIVERED" | "VOID";
  driverName: string | null;
  vehicleNo: string | null;
  invoiceNo: string | null;
  recipient: string;
  itemCount: number;
}

interface InvoiceOption {
  id: string;
  invoiceNo: string;
  contactId: string;
  address: string | null;
  items: Array<{ productId: string | null; itemName: string; quantity: string; unit: string }>;
}

export function DeliveriesClient({
  initialDeliveries,
  contacts,
  invoices,
}: {
  initialDeliveries: DeliveryRow[];
  contacts: Array<{ id: string; name: string; companyName: string | null; address: string | null }>;
  invoices: InvoiceOption[];
}) {
  const searchParams = useSearchParams();
  const [rows] = React.useState(initialDeliveries);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [invoiceId, setInvoiceId] = React.useState("");
  const [contactId, setContactId] = React.useState(contacts[0]?.id || "");
  const [deliveryDate, setDeliveryDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [driverName, setDriverName] = React.useState("");
  const [vehicleNo, setVehicleNo] = React.useState("");
  const [shippingAddress, setShippingAddress] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [items, setItems] = React.useState([{ productId: "", itemName: "", quantity: "1", unit: "pcs", notes: "" }]);

  const applyInvoice = React.useCallback(
    (invId: string) => {
      setInvoiceId(invId);
      const inv = invoices.find((x) => x.id === invId);
      if (!inv) return;
      setContactId(inv.contactId);
      setShippingAddress(inv.address || "");
      setItems(
        inv.items.map((it) => ({
          productId: it.productId || "",
          itemName: it.itemName,
          quantity: String(Number(it.quantity)),
          unit: it.unit,
          notes: "",
        }))
      );
    },
    [invoices]
  );

  React.useEffect(() => {
    const qInv = searchParams.get("invoiceId");
    if (qInv && invoices.some((i) => i.id === qInv)) {
      applyInvoice(qInv);
      setSheetOpen(true);
    }
  }, [searchParams, invoices, applyInvoice]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await fetch("/api/v1/deliveries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        invoiceId: invoiceId || null,
        contactId,
        deliveryDate,
        driverName,
        vehicleNo,
        shippingAddress,
        notes,
        items,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal membuat Surat Jalan.");
      return;
    }
    window.location.href = "/deliveries";
  };

  const handleDeliver = async (id: string) => {
    const res = await fetch(`/api/v1/deliveries/${id}/deliver`, { method: "POST" });
    if (res.ok) window.location.reload();
  };

  const handleVoid = async (dn: DeliveryRow) => {
    const reason = prompt(`Alasan membatalkan ${dn.deliveryNo}:`);
    if (!reason || reason.trim().length < 3) return;
    const res = await fetch(`/api/v1/deliveries/${dn.id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    if (res.ok) window.location.reload();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Surat Jalan (Delivery Note)
          </h1>
          <p className="text-sm text-slate-500">
            Dokumen pengiriman barang tanpa nominal harga dengan kolom tanda tangan penerima.
          </p>
        </div>
        <Button onClick={() => { setError(null); setSheetOpen(true); }} disabled={contacts.length === 0}>
          <Plus className="h-4 w-4" /> Buat Surat Jalan
        </Button>
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">Belum ada Surat Jalan.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {rows.map((dn) => (
              <div key={dn.id} className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{dn.deliveryNo}</span>
                    <Badge variant={dn.status === "DELIVERED" ? "success" : dn.status === "VOID" ? "danger" : "info"}>
                      {dn.status}
                    </Badge>
                    {dn.invoiceNo && <Badge variant="neutral">Ref: {dn.invoiceNo}</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {dn.recipient} · {dn.deliveryDate} · {dn.itemCount} item
                    {dn.driverName ? ` · Supir: ${dn.driverName}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <a href={`/api/v1/deliveries/${dn.id}/pdf`} target="_blank" rel="noreferrer">
                    <Button variant="outline" size="sm">
                      <Download className="h-3.5 w-3.5" /> PDF
                    </Button>
                  </a>
                  {dn.status === "DRAFT" && (
                    <>
                      <Button size="sm" onClick={() => handleDeliver(dn.id)}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Terkirim
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => handleVoid(dn)}>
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

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Buat Surat Jalan" className="max-w-2xl">
        <form onSubmit={handleSave} className="max-h-[75vh] space-y-3.5 overflow-y-auto pr-1">
          {error && <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
          {invoices.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Ambil dari Invoice (Opsional)</label>
              <select
                value={invoiceId}
                onChange={(e) => applyInvoice(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">Isi manual...</option>
                {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNo}</option>)}
              </select>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Penerima *</label>
              <select
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                required
              >
                {contacts.map((c) => <option key={c.id} value={c.id}>{c.companyName || c.name}</option>)}
              </select>
            </div>
            <Input label="Tanggal Kirim *" type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} required />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Nama Supir / Kurir" value={driverName} onChange={(e) => setDriverName(e.target.value)} />
            <Input label="No. Kendaraan" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} />
          </div>
          <Input label="Alamat Pengiriman" value={shippingAddress} onChange={(e) => setShippingAddress(e.target.value)} />

          <div className="space-y-2">
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 items-end gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-2.5">
                <div className="col-span-12 sm:col-span-6">
                  <Input label="Nama Barang *" value={it.itemName} onChange={(e) => setItems((p) => p.map((r, i) => (i === idx ? { ...r, itemName: e.target.value } : r)))} required />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <Input label="Qty" type="number" min="0.01" step="any" value={it.quantity} onChange={(e) => setItems((p) => p.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))} />
                </div>
                <div className="col-span-6 sm:col-span-3">
                  <Input label="Satuan" value={it.unit} onChange={(e) => setItems((p) => p.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r)))} />
                </div>
                <div className="col-span-2 flex justify-end sm:col-span-1">
                  {items.length > 1 && (
                    <button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="p-2">
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={() => setItems((p) => [...p, { productId: "", itemName: "", quantity: "1", unit: "pcs", notes: "" }])}>
              <Plus className="h-3.5 w-3.5" /> Tambah Barang
            </Button>
          </div>
          <Input label="Catatan" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSheetOpen(false)}>Batal</Button>
            <Button type="submit" disabled={saving}>{saving ? "Menyimpan..." : "Simpan Surat Jalan"}</Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
