"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  MessageCircle,
  RotateCcw,
  Send,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { formatCurrency } from "@/lib/utils";

interface InvoiceDetail {
  id: string;
  docType: "INVOICE" | "QUOTATION";
  invoiceNo: string;
  status: "DRAFT" | "SENT" | "PARTIAL" | "PAID" | "VOID";
  issueDate: string;
  dueDate: string;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  withholdingAmount: string;
  shippingAmount: string;
  totalAmount: string;
  paidAmount: string;
  balanceDue: string;
  publicToken: string;
  emeteraiSerial?: string | null;
  currency?: string;
  notes: string | null;
  terms: string | null;
  voidReason: string | null;
  contact: {
    id: string;
    name: string;
    companyName: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
  };
  items: Array<{
    id: string;
    itemName: string;
    description: string | null;
    quantity: string;
    unit: string;
    unitPrice: string;
    discountAmount: string;
    taxAmount: string;
    lineTotal: string;
  }>;
  payments: Array<{
    id: string;
    paymentNo: string;
    paymentDate: string;
    amount: string;
    withholdingTaxAmount: string;
    method: string;
    status: "POSTED" | "VOID";
    walletName: string;
  }>;
}

export function InvoiceDetailClient({
  invoice: initial,
  businessName,
  wallets,
  brandColor,
}: {
  invoice: InvoiceDetail;
  businessName: string;
  wallets: Array<{ id: string; name: string }>;
  brandColor: string;
}) {
  const router = useRouter();
  const [invoice] = React.useState(initial);
  const [payOpen, setPayOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [origin, setOrigin] = React.useState("");

  const [payForm, setPayForm] = React.useState({
    financialAccountId: wallets[0]?.id || "",
    paymentDate: new Date().toISOString().slice(0, 10),
    amount: String(Number(initial.balanceDue)),
    withholdingTaxAmount: "0",
    method: "BANK_TRANSFER",
    referenceNo: "",
    notes: "",
  });

  React.useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const publicPath = `/p/inv/${invoice.publicToken}`;
  const publicFullUrl = origin ? `${origin}${publicPath}` : publicPath;

  const waHref = React.useMemo(() => {
    const label = invoice.docType === "QUOTATION" ? "Penawaran" : "Invoice";
    const text = `Halo, berikut ${label} *${invoice.invoiceNo}* dari *${businessName}*.\n\nTotal: *${formatCurrency(invoice.totalAmount)}*\nSisa Tagihan: *${formatCurrency(invoice.balanceDue)}*\nJatuh Tempo: *${invoice.dueDate}*\n\nLihat rincian & unduh PDF:\n${publicFullUrl}\n\nTerima kasih.`;
    const digits = invoice.contact.phone?.replace(/\D/g, "") || "";
    const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
    return `${normalized ? `https://wa.me/${normalized}` : "https://wa.me/"}?text=${encodeURIComponent(text)}`;
  }, [invoice, businessName, publicFullUrl]);

  const handleCopyLink = async () => {
    await navigator.clipboard.writeText(publicFullUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleIssue = async () => {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/v1/invoices/${invoice.id}/issue`, {
      method: "POST",
    });
    const json = await res.json();
    setLoading(false);
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal menerbitkan dokumen.");
      return;
    }
    router.refresh();
    window.location.reload();
  };

  const handleConvert = async () => {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/v1/invoices/${invoice.id}/convert`, {
      method: "POST",
    });
    const json = await res.json();
    setLoading(false);
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal mengonversi penawaran.");
      return;
    }
    router.push(`/invoices/${json.data.id}`);
  };

  const handleVoid = async () => {
    const reason = prompt(`Alasan membatalkan (VOID) ${invoice.invoiceNo}:`);
    if (!reason || reason.trim().length < 3) return;
    setLoading(true);
    const res = await fetch(`/api/v1/invoices/${invoice.id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    const json = await res.json();
    setLoading(false);
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal membatalkan dokumen.");
      return;
    }
    window.location.reload();
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const totalAllocated = (
      Number(payForm.amount || 0) + Number(payForm.withholdingTaxAmount || 0)
    ).toFixed(2);
    const res = await fetch("/api/v1/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        direction: "IN",
        contactId: invoice.contact.id,
        financialAccountId: payForm.financialAccountId,
        paymentDate: payForm.paymentDate,
        amount: payForm.amount,
        withholdingTaxAmount: payForm.withholdingTaxAmount || "0",
        method: payForm.method,
        referenceNo: payForm.referenceNo,
        notes: payForm.notes,
        allocations: [{ invoiceId: invoice.id, allocatedAmount: totalAllocated }],
      }),
    });
    const json = await res.json();
    setLoading(false);
    if (!res.ok || !json.ok) {
      setError(json.error?.message || "Gagal mencatat pembayaran.");
      return;
    }
    setPayOpen(false);
    window.location.reload();
  };

  const handleVoidPayment = async (paymentId: string, paymentNo: string) => {
    const reason = prompt(`Alasan membatalkan pembayaran ${paymentNo}:`);
    if (!reason || reason.trim().length < 3) return;
    const res = await fetch(`/api/v1/payments/${paymentId}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      alert(json.error?.message || "Gagal membatalkan pembayaran.");
      return;
    }
    window.location.reload();
  };

  const badgeVariant =
    invoice.status === "PAID"
      ? "success"
      : invoice.status === "PARTIAL"
        ? "warning"
        : invoice.status === "VOID"
          ? "danger"
          : invoice.status === "SENT"
            ? "info"
            : "neutral";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Link href="/invoices" className="shrink-0">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4.5 w-4.5" />
            </Button>
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">{invoice.invoiceNo}</h1>
              <Badge variant={badgeVariant}>{invoice.status}</Badge>
              {invoice.docType === "QUOTATION" && <Badge variant="neutral">Penawaran</Badge>}
              {invoice.emeteraiSerial && (
                <Badge variant="success">e-Meterai: {invoice.emeteraiSerial}</Badge>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {invoice.contact.companyName || invoice.contact.name} · Tempo {invoice.dueDate}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <a href={`/api/v1/invoices/${invoice.id}/pdf`} target="_blank" rel="noreferrer">
            <Button variant="outline" size="sm">
              <Download className="h-4 w-4" />
              PDF
            </Button>
          </a>
          {invoice.docType === "INVOICE" && invoice.status !== "VOID" && (
            <Link href={`/deliveries?invoiceId=${invoice.id}`}>
              <Button variant="outline" size="sm">
                Surat Jalan
              </Button>
            </Link>
          )}
          {invoice.status === "DRAFT" && (
            <Button size="sm" onClick={handleIssue} disabled={loading}>
              <Send className="h-4 w-4" />
              Terbitkan
            </Button>
          )}
          {invoice.docType === "QUOTATION" && invoice.status !== "VOID" && (
            <Button size="sm" variant="secondary" onClick={handleConvert} disabled={loading}>
              <ArrowRightLeft className="h-4 w-4" />
              Jadikan Invoice
            </Button>
          )}
          {invoice.docType === "INVOICE" &&
            (invoice.status === "SENT" || invoice.status === "PARTIAL") && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={loading}
                  onClick={async () => {
                    setLoading(true);
                    setError(null);
                    const res = await fetch(`/api/v1/invoices/${invoice.id}/payment-link`, {
                      method: "POST",
                    });
                    const json = await res.json();
                    setLoading(false);
                    if (!res.ok || !json.ok) {
                      setError(json.error?.message || "Gagal membuat payment link.");
                      return;
                    }
                    window.open(json.data.checkoutUrl, "_blank", "noopener,noreferrer");
                  }}
                >
                  <CreditCard className="h-4 w-4 text-teal-700" />
                  Link Bayar Online
                </Button>
                <Button size="sm" onClick={() => setPayOpen(true)}>
                  <CheckCircle2 className="h-4 w-4" />
                  Catat Pembayaran
                </Button>
              </>
            )}
          {invoice.docType === "INVOICE" && invoice.status !== "DRAFT" && invoice.status !== "VOID" && !invoice.emeteraiSerial && (
            <Button
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={async () => {
                if (!confirm("Bubuhkan e-Meterai elektronik pada invoice ini?")) return;
                setLoading(true);
                const res = await fetch(`/api/v1/invoices/${invoice.id}/stamp-emeterai`, { method: "POST" });
                const json = await res.json();
                setLoading(false);
                if (!res.ok || !json.ok) {
                  setError(json.error?.message || "Gagal membubuhkan e-Meterai.");
                  return;
                }
                window.location.reload();
              }}
            >
              e-Meterai
            </Button>
          )}
          {invoice.status !== "VOID" && (
            <Button size="sm" variant="outline" onClick={handleVoid} disabled={loading}>
              <RotateCcw className="h-4 w-4 text-rose-600" />
              Void
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Share Panel */}
      <Card className="border-teal-200 bg-teal-50/40 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold text-teal-900">
              Tautan Tagihan Publik (Dapat Dibuka Klien Tanpa Login)
            </p>
            <p className="mt-0.5 truncate text-xs text-teal-700">{publicFullUrl}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={handleCopyLink}>
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Tersalin" : "Salin Link"}
            </Button>
            <Link href={publicPath} target="_blank">
              <Button variant="outline" size="sm">
                <ExternalLink className="h-3.5 w-3.5" />
                Buka
              </Button>
            </Link>
            <a href={waHref} target="_blank" rel="noreferrer">
              <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700">
                <MessageCircle className="h-4 w-4" />
                Kirim WhatsApp
              </Button>
            </a>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Document Summary */}
        <Card className="overflow-hidden lg:col-span-2">
          <div className="h-1.5" style={{ backgroundColor: brandColor }} />
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div>
                <p className="text-slate-400">Tanggal Terbit</p>
                <p className="font-semibold text-slate-900">{invoice.issueDate}</p>
              </div>
              <div>
                <p className="text-slate-400">Jatuh Tempo</p>
                <p className="font-semibold text-slate-900">{invoice.dueDate}</p>
              </div>
              <div>
                <p className="text-slate-400">Total Tagihan</p>
                <p className="font-bold tabular-nums text-slate-900">
                  {formatCurrency(invoice.totalAmount)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Sisa Tagihan</p>
                <p className="font-bold tabular-nums text-teal-700">
                  {formatCurrency(invoice.balanceDue)}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto border-t border-slate-100 pt-3">
              <table className="w-full min-w-[460px] text-left text-xs">
                <thead className="text-slate-400 uppercase">
                  <tr>
                    <th className="py-2">Item</th>
                    <th className="py-2 text-right whitespace-nowrap">Qty</th>
                    <th className="py-2 text-right whitespace-nowrap">Harga</th>
                    <th className="py-2 text-right whitespace-nowrap">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoice.items.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-slate-900">{it.itemName}</p>
                        {it.description && (
                          <p className="text-slate-500">{it.description}</p>
                        )}
                      </td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap tabular-nums text-slate-600">
                        {Number(it.quantity)} {it.unit}
                      </td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap tabular-nums text-slate-600">
                        {formatCurrency(it.unitPrice)}
                      </td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap font-semibold tabular-nums text-slate-900">
                        {formatCurrency(it.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="ml-auto max-w-xs space-y-1.5 border-t border-slate-100 pt-3 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(invoice.subtotal)}</span>
              </div>
              {Number(invoice.discountAmount) > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>Diskon</span>
                  <span className="tabular-nums">-{formatCurrency(invoice.discountAmount)}</span>
                </div>
              )}
              {Number(invoice.taxAmount) > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>Pajak</span>
                  <span className="tabular-nums">{formatCurrency(invoice.taxAmount)}</span>
                </div>
              )}
              {Number(invoice.shippingAmount) > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>Biaya Kirim</span>
                  <span className="tabular-nums">{formatCurrency(invoice.shippingAmount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(invoice.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Sudah Dibayar</span>
                <span className="tabular-nums">-{formatCurrency(invoice.paidAmount)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-teal-800">
                <span>Sisa Tagihan</span>
                <span className="tabular-nums">{formatCurrency(invoice.balanceDue)}</span>
              </div>
            </div>

            {invoice.voidReason && (
              <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
                Alasan VOID: {invoice.voidReason}
              </div>
            )}
          </div>
        </Card>

        {/* Payment History */}
        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Riwayat Pembayaran</h2>
          {invoice.payments.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-3 py-6 text-center text-xs text-slate-500">
              Belum ada pembayaran tercatat.
            </p>
          ) : (
            <div className="space-y-2.5">
              {invoice.payments.map((p) => (
                <div
                  key={p.id}
                  className={`rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs ${
                    p.status === "VOID" ? "opacity-55" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{p.paymentNo}</span>
                    <Badge variant={p.status === "VOID" ? "danger" : "success"}>
                      {p.status}
                    </Badge>
                  </div>
                  <p className="mt-1 font-bold tabular-nums text-emerald-700">
                    {formatCurrency(p.amount)}
                  </p>
                  {Number(p.withholdingTaxAmount) > 0 && (
                    <p className="text-amber-700">
                      + Potongan PPh: {formatCurrency(p.withholdingTaxAmount)}
                    </p>
                  )}
                  <p className="mt-0.5 text-slate-500">
                    {p.paymentDate} · {p.walletName} · {p.method}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <a
                      href={`/api/v1/payments/${p.id}/receipt-pdf`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-teal-700 hover:underline"
                    >
                      Kuitansi PDF
                    </a>
                    {p.status === "POSTED" && (
                      <button
                        type="button"
                        onClick={() => handleVoidPayment(p.id, p.paymentNo)}
                        className="font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        Void
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Record Payment Sheet */}
      <Sheet open={payOpen} onClose={() => setPayOpen(false)} title="Catat Pembayaran Masuk">
        <form onSubmit={handleRecordPayment} className="space-y-3.5">
          {error && (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
          )}
          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            Sisa tagihan saat ini:{" "}
            <strong className="text-slate-900">{formatCurrency(invoice.balanceDue)}</strong>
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
              label="Nominal Diterima *"
              type="number"
              min="1"
              step="0.01"
              value={payForm.amount}
              onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
              required
            />
          </div>
          <Input
            label="Potongan Pajak / PPh 23 (Opsional)"
            type="number"
            min="0"
            step="0.01"
            value={payForm.withholdingTaxAmount}
            onChange={(e) =>
              setPayForm({ ...payForm, withholdingTaxAmount: e.target.value })
            }
            hint="Jika klien memotong PPh 23, total pelunasan = nominal diterima + PPh."
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Masuk ke Akun *</label>
              <select
                value={payForm.financialAccountId}
                onChange={(e) =>
                  setPayForm({ ...payForm, financialAccountId: e.target.value })
                }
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
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Metode</label>
              <select
                value={payForm.method}
                onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="BANK_TRANSFER">Transfer Bank</option>
                <option value="CASH">Tunai</option>
                <option value="QRIS">QRIS</option>
                <option value="EWALLET">E-Wallet</option>
                <option value="VIRTUAL_ACCOUNT">Virtual Account</option>
              </select>
            </div>
          </div>
          <Input
            label="No. Referensi (Opsional)"
            value={payForm.referenceNo}
            onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPayOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Memproses..." : "Simpan Pembayaran"}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
