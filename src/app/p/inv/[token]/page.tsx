import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Download, MessageCircle } from "lucide-react";
import { prisma } from "@/server/db";
import { formatDateID } from "@/server/lib/dates";
import { formatIDR } from "@/server/lib/money";
import { normalizeIndoPhone } from "@/shared/schemas/master";
import { CopyAccountButton } from "./CopyAccountButton";
import { PayOnlineButton } from "./PayOnlineButton";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tagihan Invoice",
  robots: { index: false, follow: false },
};

export default async function PublicInvoicePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const invoice = await prisma.invoice.findUnique({
    where: { publicToken: token },
    include: {
      contact: { select: { name: true, companyName: true, address: true } },
      business: true,
      items: { orderBy: { sortOrder: "asc" } },
    },
  });

  if (!invoice) notFound();

  const bankAccounts = await prisma.financialAccount.findMany({
    where: {
      businessId: invoice.businessId,
      showOnInvoice: true,
      isActive: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const today = new Date();
  const isOverdue =
    invoice.docType === "INVOICE" &&
    (invoice.status === "SENT" || invoice.status === "PARTIAL") &&
    new Date(invoice.dueDate) < today;

  const statusLabel =
    invoice.status === "PAID"
      ? "LUNAS"
      : invoice.status === "VOID"
        ? "DIBATALKAN"
        : isOverdue
          ? "JATUH TEMPO"
          : invoice.status === "PARTIAL"
            ? "DIBAYAR SEBAGIAN"
            : invoice.docType === "QUOTATION"
              ? "PENAWARAN"
              : "BELUM LUNAS";

  const statusClass =
    invoice.status === "PAID"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : invoice.status === "VOID" || isOverdue
        ? "bg-rose-50 text-rose-700 border-rose-200"
        : "bg-amber-50 text-amber-700 border-amber-200";

  const bizPhone = normalizeIndoPhone(invoice.business.phone);
  const waConfirmHref = bizPhone
    ? `https://wa.me/${bizPhone}?text=${encodeURIComponent(
        `Halo ${invoice.business.name}, saya ingin konfirmasi pembayaran untuk ${invoice.invoiceNo} sejumlah ${formatIDR(invoice.balanceDue.toString())}.`
      )}`
    : null;

  return (
    <div className="min-h-screen bg-slate-100 px-3 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div
          className="h-2.5 w-full"
          style={{ backgroundColor: invoice.business.brandColor }}
        />

        {/* Business Header */}
        <div className="border-b border-slate-100 p-6 text-center sm:p-8">
          <h1 className="text-xl font-bold text-slate-900">
            {invoice.business.name}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {[invoice.business.address, invoice.business.phone, invoice.business.email]
              .filter(Boolean)
              .join(" · ")}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <span className={statusClass + " rounded-full px-3 py-1 text-xs font-bold border"}>
              {statusLabel}
            </span>
            {invoice.emeteraiSerial && (
              <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">
                e-Meterai Resmi: {invoice.emeteraiSerial}
              </span>
            )}
          </div>
        </div>

        {/* Invoice Meta */}
        <div className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {invoice.docType === "QUOTATION" ? "Penawaran" : "Invoice"}
              </p>
              <p className="text-lg font-bold text-slate-900">
                {invoice.invoiceNo}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Kepada:{" "}
                <span className="font-semibold text-slate-800">
                  {invoice.contact.companyName || invoice.contact.name}
                </span>
              </p>
            </div>
            <div className="text-xs text-slate-500 sm:text-right">
              <p>Tanggal Terbit: {formatDateID(invoice.issueDate)}</p>
              <p className="mt-0.5 font-semibold text-slate-700">
                Jatuh Tempo: {formatDateID(invoice.dueDate)}
              </p>
            </div>
          </div>

          {/* Items */}
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-slate-50/50 px-4">
            {invoice.items.map((it) => (
              <div
                key={it.id}
                className="flex items-start justify-between gap-3 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-900">{it.itemName}</p>
                  <p className="text-xs text-slate-500">
                    {Number(it.quantity)} {it.unit} ×{" "}
                    {formatIDR(it.unitPrice.toString())}
                  </p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums text-slate-900">
                  {formatIDR(it.lineTotal.toString())}
                </p>
              </div>
            ))}
          </div>

          {/* Totals */}
          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-slate-500">
              <span>Subtotal</span>
              <span className="tabular-nums">
                {formatIDR(invoice.subtotal.toString())}
              </span>
            </div>
            {Number(invoice.discountAmount) > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>Diskon</span>
                <span className="tabular-nums">
                  -{formatIDR(invoice.discountAmount.toString())}
                </span>
              </div>
            )}
            {Number(invoice.taxAmount) > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>Pajak (PPN/PB1)</span>
                <span className="tabular-nums">
                  {formatIDR(invoice.taxAmount.toString())}
                </span>
              </div>
            )}
            {Number(invoice.shippingAmount) > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>Biaya Kirim</span>
                <span className="tabular-nums">
                  {formatIDR(invoice.shippingAmount.toString())}
                </span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
              <span>Total Tagihan</span>
              <span className="tabular-nums">
                {formatIDR(invoice.totalAmount.toString())}
              </span>
            </div>
            {Number(invoice.paidAmount) > 0 && (
              <>
                <div className="flex justify-between text-emerald-700">
                  <span>Sudah Dibayar</span>
                  <span className="tabular-nums">
                    -{formatIDR(invoice.paidAmount.toString())}
                  </span>
                </div>
                <div className="flex justify-between rounded-xl bg-teal-50 px-3.5 py-2.5 text-base font-bold text-teal-900">
                  <span>Sisa Tagihan</span>
                  <span className="tabular-nums">
                    {formatIDR(invoice.balanceDue.toString())}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Online Payment CTA (Paper.id style) */}
          {invoice.docType === "INVOICE" &&
            (invoice.status === "SENT" || invoice.status === "PARTIAL") &&
            Number(invoice.balanceDue) > 0 && (
              <PayOnlineButton
                publicToken={invoice.publicToken}
                brandColor={invoice.business.brandColor}
              />
            )}

          {/* Bank Instructions */}
          {bankAccounts.length > 0 && invoice.status !== "PAID" && invoice.status !== "VOID" && (
            <div className="space-y-2.5 rounded-2xl border border-slate-200 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Instruksi Pembayaran Transfer
              </p>
              {bankAccounts.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {b.bankName || b.name}
                    </p>
                    <p className="text-xs font-semibold tabular-nums text-slate-700">
                      {b.accountNumber || "-"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      a.n. {b.accountHolder || invoice.business.name}
                    </p>
                  </div>
                  {b.accountNumber && (
                    <CopyAccountButton accountNumber={b.accountNumber} />
                  )}
                </div>
              ))}
            </div>
          )}

          {invoice.notes && (
            <div className="text-xs text-slate-500">
              <p className="font-semibold text-slate-700">Catatan:</p>
              <p className="mt-0.5 whitespace-pre-line">{invoice.notes}</p>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
            <a
              href={`/api/v1/public/invoices/${invoice.publicToken}/pdf`}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              Unduh PDF
            </a>
            {waConfirmHref && invoice.status !== "VOID" && (
              <a
                href={waConfirmHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                Konfirmasi via WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
