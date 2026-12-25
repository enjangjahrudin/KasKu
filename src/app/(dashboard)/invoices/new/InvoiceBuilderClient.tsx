"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Plus, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { formatCurrency } from "@/lib/utils";

interface ContactOpt {
  id: string;
  name: string;
  companyName: string | null;
  paymentTermDays: number;
}
interface ProductOpt {
  id: string;
  name: string;
  description: string | null;
  unit: string;
  sellPrice: string;
  defaultTaxRateId: string | null;
}
interface TaxOpt {
  id: string;
  name: string;
  rate: string;
  taxType: "ADDITIVE" | "WITHHOLDING";
}
interface CostCenterOpt {
  id: string;
  code: string;
  name: string;
}
interface BankOpt {
  id: string;
  name: string;
  bankName: string | null;
  accountNumber: string | null;
  accountHolder: string | null;
}

interface LineRow {
  productId: string;
  itemName: string;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discountAmount: string;
  taxRateId: string;
}

function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function InvoiceBuilderClient({
  businessName,
  businessAddress,
  businessBrandColor,
  defaultFooterNote,
  initialContacts,
  products,
  taxRates,
  costCenters,
  bankAccounts,
}: {
  businessName: string;
  businessAddress: string | null;
  businessBrandColor: string;
  defaultFooterNote: string;
  initialContacts: ContactOpt[];
  products: ProductOpt[];
  taxRates: TaxOpt[];
  costCenters: CostCenterOpt[];
  bankAccounts: BankOpt[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const today = new Date().toISOString().slice(0, 10);

  const [contacts, setContacts] = React.useState(initialContacts);
  const [quickContactOpen, setQuickContactOpen] = React.useState(false);
  const [qcName, setQcName] = React.useState("");
  const [qcPhone, setQcPhone] = React.useState("");

  const [docType, setDocType] = React.useState<"INVOICE" | "QUOTATION">(
    searchParams.get("docType") === "QUOTATION" ? "QUOTATION" : "INVOICE"
  );
  const [contactId, setContactId] = React.useState(initialContacts[0]?.id || "");
  const [costCenterId, setCostCenterId] = React.useState("");
  const [issueDate, setIssueDate] = React.useState(today);
  const [dueDate, setDueDate] = React.useState(addDaysISO(today, 14));
  const [currency, setCurrency] = React.useState("IDR");
  const [exchangeRate, setExchangeRate] = React.useState("1");
  const [discountType, setDiscountType] = React.useState<"FIXED" | "PERCENT">("FIXED");
  const [discountValue, setDiscountValue] = React.useState("0");
  const [shippingAmount, setShippingAmount] = React.useState("0");
  const [notes, setNotes] = React.useState(defaultFooterNote);
  const [terms, setTerms] = React.useState("");
  const [items, setItems] = React.useState<LineRow[]>([
    {
      productId: "",
      itemName: "",
      description: "",
      quantity: "1",
      unit: "paket",
      unitPrice: "",
      discountAmount: "0",
      taxRateId: "",
    },
  ]);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const taxMap = React.useMemo(
    () => new Map(taxRates.map((t) => [t.id, t])),
    [taxRates]
  );

  // Kalkulasi live preview (server tetap menghitung ulang dengan Decimal.js)
  const preview = React.useMemo(() => {
    let subtotal = 0;
    let lineDisc = 0;
    let addTax = 0;
    let whtTax = 0;
    for (const it of items) {
      const q = Number(it.quantity || 0);
      const p = Number(it.unitPrice || 0);
      const d = Number(it.discountAmount || 0);
      const gross = q * p;
      const net = Math.max(0, gross - d);
      subtotal += gross;
      lineDisc += d;
      const t = it.taxRateId ? taxMap.get(it.taxRateId) : undefined;
      if (t) {
        const amt = (net * Number(t.rate)) / 100;
        if (t.taxType === "WITHHOLDING") whtTax += amt;
        else addTax += amt;
      }
    }
    const netAfterLine = Math.max(0, subtotal - lineDisc);
    const dv = Number(discountValue || 0);
    const subDisc =
      discountType === "PERCENT" ? (netAfterLine * dv) / 100 : Math.min(dv, netAfterLine);
    const ship = Number(shippingAmount || 0);
    const total = subtotal - lineDisc - subDisc + addTax + ship;
    return { subtotal, discount: lineDisc + subDisc, addTax, whtTax, ship, total };
  }, [items, taxMap, discountType, discountValue, shippingAmount]);

  const updateLine = (idx: number, patch: Partial<LineRow>) => {
    setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleSelectProduct = (idx: number, productId: string) => {
    const p = products.find((x) => x.id === productId);
    if (!p) {
      updateLine(idx, { productId: "" });
      return;
    }
    updateLine(idx, {
      productId: p.id,
      itemName: p.name,
      description: p.description || "",
      unit: p.unit,
      unitPrice: String(Number(p.sellPrice)),
      taxRateId: p.defaultTaxRateId || "",
    });
  };

  const handleQuickAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qcName.trim()) return;
    const res = await fetch("/api/v1/contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "CUSTOMER",
        name: qcName.trim(),
        phone: qcPhone.trim(),
        paymentTermDays: 14,
      }),
    });
    const json = await res.json();
    if (res.ok && json.ok) {
      setContacts((prev) => [...prev, json.data]);
      setContactId(json.data.id);
      setQuickContactOpen(false);
      setQcName("");
      setQcPhone("");
    }
  };

  const submitInvoice = async (issueImmediately: boolean) => {
    setError(null);
    if (!contactId) {
      setError("Pilih pelanggan terlebih dahulu (atau klik + untuk menambah).");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/v1/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          docType,
          contactId,
          costCenterId: costCenterId || null,
          issueDate,
          dueDate,
          currency,
          exchangeRate: currency === "IDR" ? "1" : exchangeRate || "1",
          discountType: Number(discountValue) > 0 ? discountType : null,
          discountValue: Number(discountValue) > 0 ? discountValue : "0",
          shippingAmount: shippingAmount || "0",
          notes,
          terms,
          issueImmediately,
          items: items.map((it) => ({
            productId: it.productId || null,
            itemName: it.itemName,
            description: it.description,
            quantity: it.quantity,
            unit: it.unit,
            unitPrice: it.unitPrice || "0",
            discountAmount: it.discountAmount || "0",
            taxRateId: it.taxRateId || null,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error?.message || "Gagal membuat dokumen.");
        return;
      }
      router.push(`/invoices/${json.data.id}`);
      router.refresh();
    } catch {
      setError("Koneksi gagal.");
    } finally {
      setSaving(false);
    }
  };

  const selectedContact = contacts.find((c) => c.id === contactId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href="/invoices">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4.5 w-4.5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              {docType === "QUOTATION" ? "Buat Penawaran Baru" : "Buat Invoice Baru"}
            </h1>
            <p className="text-xs text-slate-500">
              Nomor dokumen dibuat otomatis saat disimpan.
            </p>
          </div>
        </div>
        <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
          {(["INVOICE", "QUOTATION"] as const).map((dt) => (
            <button
              key={dt}
              type="button"
              onClick={() => setDocType(dt)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                docType === dt ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
              }`}
            >
              {dt === "INVOICE" ? "Invoice" : "Penawaran"}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Split-Screen Desktop Layout */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Form Left */}
        <div className="space-y-4 xl:col-span-7">
          <Card className="p-5 space-y-4">
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Pelanggan *
                </label>
                <select
                  value={contactId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setContactId(nextId);
                    const c = contacts.find((x) => x.id === nextId);
                    if (c) setDueDate(addDaysISO(issueDate, c.paymentTermDays));
                  }}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">Pilih pelanggan...</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName ? `${c.companyName} (${c.name})` : c.name}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                variant="outline"
                size="icon"
                className="h-10 w-10 shrink-0"
                title="Tambah pelanggan cepat"
                onClick={() => setQuickContactOpen(true)}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                label="Tanggal Terbit"
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
              />
              <Input
                label="Jatuh Tempo"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Proyek / Cabang
                </label>
                <select
                  value={costCenterId}
                  onChange={(e) => setCostCenterId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">Opsional</option>
                  {costCenters.map((cc) => (
                    <option key={cc.id} value={cc.id}>
                      {cc.code} — {cc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Mata Uang</label>
                <select
                  value={currency}
                  onChange={(e) => {
                    setCurrency(e.target.value);
                    if (e.target.value === "IDR") setExchangeRate("1");
                  }}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="IDR">IDR (Rupiah)</option>
                  <option value="USD">USD</option>
                  <option value="SGD">SGD</option>
                  <option value="EUR">EUR</option>
                  <option value="MYR">MYR</option>
                </select>
              </div>
              {currency !== "IDR" && (
                <Input
                  label={`Kurs 1 ${currency} → IDR`}
                  type="number"
                  min="1"
                  step="any"
                  value={exchangeRate}
                  onChange={(e) => setExchangeRate(e.target.value)}
                />
              )}
            </div>
          </Card>

          {/* Items */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Rincian Item</h2>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    {
                      productId: "",
                      itemName: "",
                      description: "",
                      quantity: "1",
                      unit: "pcs",
                      unitPrice: "",
                      discountAmount: "0",
                      taxRateId: "",
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Baris
              </Button>
            </div>

            <div className="space-y-3">
              {items.map((it, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    {products.length > 0 && (
                      <select
                        value={it.productId}
                        onChange={(e) => handleSelectProduct(idx, e.target.value)}
                        className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-600"
                      >
                        <option value="">Ambil dari katalog...</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({formatCurrency(p.sellPrice)})
                          </option>
                        ))}
                      </select>
                    )}
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="ml-auto rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <Input
                      placeholder="Nama item / jasa *"
                      value={it.itemName}
                      onChange={(e) => updateLine(idx, { itemName: e.target.value })}
                    />
                    <Input
                      placeholder="Deskripsi singkat (opsional)"
                      value={it.description}
                      onChange={(e) => updateLine(idx, { description: e.target.value })}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    <Input
                      label="Qty"
                      type="number"
                      min="0.01"
                      step="any"
                      value={it.quantity}
                      onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                    />
                    <Input
                      label="Satuan"
                      value={it.unit}
                      onChange={(e) => updateLine(idx, { unit: e.target.value })}
                    />
                    <Input
                      label="Harga"
                      type="number"
                      min="0"
                      step="0.01"
                      value={it.unitPrice}
                      onChange={(e) => updateLine(idx, { unitPrice: e.target.value })}
                    />
                    <Input
                      label="Diskon"
                      type="number"
                      min="0"
                      step="0.01"
                      value={it.discountAmount}
                      onChange={(e) => updateLine(idx, { discountAmount: e.target.value })}
                    />
                    <div className="col-span-2 space-y-1.5 sm:col-span-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        Pajak
                      </label>
                      <select
                        value={it.taxRateId}
                        onChange={(e) => updateLine(idx, { taxRateId: e.target.value })}
                        className="h-10 w-full rounded-xl border border-slate-300 bg-white px-2 text-xs"
                      >
                        <option value="">-</option>
                        {taxRates.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Tipe Diskon Total
                </label>
                <select
                  value={discountType}
                  onChange={(e) =>
                    setDiscountType(e.target.value as "FIXED" | "PERCENT")
                  }
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="FIXED">Nominal (Rp)</option>
                  <option value="PERCENT">Persen (%)</option>
                </select>
              </div>
              <Input
                label="Nilai Diskon"
                type="number"
                min="0"
                step="0.01"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
              />
              <Input
                label="Biaya Kirim / Lain"
                type="number"
                min="0"
                step="0.01"
                value={shippingAmount}
                onChange={(e) => setShippingAmount(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Catatan</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Syarat &amp; Ketentuan
                </label>
                <textarea
                  rows={2}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </Card>

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              size="lg"
              disabled={saving}
              onClick={() => submitInvoice(false)}
            >
              Simpan Draf
            </Button>
            <Button
              size="lg"
              disabled={saving}
              onClick={() => submitInvoice(true)}
            >
              <Send className="h-4 w-4" />
              {saving ? "Menyimpan..." : "Terbitkan & Siapkan Link"}
            </Button>
          </div>
        </div>

        {/* Live Preview Right */}
        <div className="xl:col-span-5">
          <div className="sticky top-20 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="h-2 w-full" style={{ backgroundColor: businessBrandColor }} />
            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-base font-bold text-slate-900">{businessName}</p>
                  {businessAddress && (
                    <p className="text-xs text-slate-500">{businessAddress}</p>
                  )}
                </div>
                <div className="text-right">
                  <p
                    className="text-lg font-extrabold tracking-tight"
                    style={{ color: businessBrandColor }}
                  >
                    {docType === "QUOTATION" ? "PENAWARAN" : "INVOICE"}
                  </p>
                  <p className="text-xs text-slate-400">Pratinjau Otomatis</p>
                </div>
              </div>

              <div className="flex justify-between border-y border-slate-100 py-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-400">KEPADA:</p>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {selectedContact?.companyName || selectedContact?.name || "-"}
                  </p>
                </div>
                <div className="text-right text-slate-600">
                  <p>Terbit: {issueDate}</p>
                  <p>Tempo: {dueDate}</p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                {items.map((it, idx) => {
                  const lineNet =
                    Math.max(0, Number(it.quantity || 0) * Number(it.unitPrice || 0) - Number(it.discountAmount || 0));
                  return (
                    <div key={idx} className="flex justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800">
                          {it.itemName || `Item #${idx + 1}`}
                        </p>
                        <p className="text-slate-400">
                          {it.quantity || 0} {it.unit} × {formatCurrency(it.unitPrice || 0)}
                        </p>
                      </div>
                      <p className="shrink-0 font-semibold tabular-nums text-slate-900">
                        {formatCurrency(lineNet)}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatCurrency(preview.subtotal)}</span>
                </div>
                {preview.discount > 0 && (
                  <div className="flex justify-between text-slate-500">
                    <span>Diskon</span>
                    <span className="tabular-nums">-{formatCurrency(preview.discount)}</span>
                  </div>
                )}
                {preview.addTax > 0 && (
                  <div className="flex justify-between text-slate-500">
                    <span>Pajak (PPN/PB1)</span>
                    <span className="tabular-nums">{formatCurrency(preview.addTax)}</span>
                  </div>
                )}
                {preview.ship > 0 && (
                  <div className="flex justify-between text-slate-500">
                    <span>Biaya Kirim</span>
                    <span className="tabular-nums">{formatCurrency(preview.ship)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                  <span>Total Tagihan</span>
                  <span className="tabular-nums" style={{ color: businessBrandColor }}>
                    {formatCurrency(preview.total)}
                  </span>
                </div>
                {preview.whtTax > 0 && (
                  <div className="flex justify-between text-[11px] text-amber-700">
                    <span>Est. Potongan PPh</span>
                    <span className="tabular-nums">-{formatCurrency(preview.whtTax)}</span>
                  </div>
                )}
              </div>

              {bankAccounts.length > 0 && (
                <div className="rounded-xl bg-slate-50 p-3 text-xs">
                  <p className="font-bold text-slate-700">Rekening Pembayaran</p>
                  {bankAccounts.slice(0, 2).map((b) => (
                    <p key={b.id} className="mt-0.5 text-slate-500">
                      {b.bankName || b.name}: {b.accountNumber || "-"} a.n.{" "}
                      {b.accountHolder || businessName}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Quick Add Contact Sheet */}
      <Sheet
        open={quickContactOpen}
        onClose={() => setQuickContactOpen(false)}
        title="Tambah Pelanggan Cepat"
      >
        <form onSubmit={handleQuickAddContact} className="space-y-3">
          <Input
            label="Nama Pelanggan / Perusahaan *"
            value={qcName}
            onChange={(e) => setQcName(e.target.value)}
            required
          />
          <Input
            label="No. WhatsApp (Opsional)"
            placeholder="0812xxxxxxxx"
            value={qcPhone}
            onChange={(e) => setQcPhone(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setQuickContactOpen(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan &amp; Pilih</Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
