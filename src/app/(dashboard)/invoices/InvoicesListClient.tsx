"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { formatCurrency } from "@/lib/utils";

interface InvoiceRow {
  id: string;
  docType: "INVOICE" | "QUOTATION";
  invoiceNo: string;
  status: "DRAFT" | "SENT" | "PARTIAL" | "PAID" | "VOID";
  issueDate: string;
  dueDate: string;
  totalAmount: string;
  balanceDue: string;
  isOverdue: boolean;
  contact: { name: string; companyName: string | null };
}

const STATUS_BADGE: Record<InvoiceRow["status"], "neutral" | "info" | "warning" | "success" | "danger"> = {
  DRAFT: "neutral",
  SENT: "info",
  PARTIAL: "warning",
  PAID: "success",
  VOID: "danger",
};

const STATUS_LABEL: Record<InvoiceRow["status"], string> = {
  DRAFT: "Draf",
  SENT: "Terkirim",
  PARTIAL: "Sebagian",
  PAID: "Lunas",
  VOID: "Void",
};

export function InvoicesListClient({
  initialInvoices,
}: {
  initialInvoices: InvoiceRow[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = React.useState("ALL");
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    if (searchParams.get("action") === "new") {
      router.replace("/invoices/new");
    }
  }, [searchParams, router]);

  const filtered = initialInvoices.filter((inv) => {
    if (tab === "OVERDUE" && !inv.isOverdue) return false;
    if (tab === "QUOTATION" && inv.docType !== "QUOTATION") return false;
    if (
      ["DRAFT", "SENT", "PARTIAL", "PAID"].includes(tab) &&
      (inv.docType !== "INVOICE" || inv.status !== tab)
    ) {
      return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      inv.invoiceNo.toLowerCase().includes(q) ||
      inv.contact.name.toLowerCase().includes(q) ||
      (inv.contact.companyName || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Invoice &amp; Penawaran
          </h1>
          <p className="text-sm text-slate-500">
            Kelola tagihan klien, kirim link pembayaran via WhatsApp, &amp; catat pelunasan.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/invoices/recurring">
            <Button variant="outline">Invoice Berulang</Button>
          </Link>
          <Link href="/invoices/new?docType=QUOTATION">
            <Button variant="outline">Buat Penawaran</Button>
          </Link>
          <Link href="/invoices/new">
            <Button>
              <Plus className="h-4 w-4" />
              Buat Invoice
            </Button>
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {[
            ["ALL", "Semua"],
            ["DRAFT", "Draf"],
            ["SENT", "Terkirim"],
            ["PARTIAL", "Sebagian"],
            ["OVERDUE", "Jatuh Tempo"],
            ["PAID", "Lunas"],
            ["QUOTATION", "Penawaran"],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === k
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
            placeholder="Cari no. invoice / klien..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-semibold text-slate-700">
            Belum ada invoice atau penawaran
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Klik &ldquo;Buat Invoice&rdquo; untuk mengirim tagihan pertama Anda.
          </p>
          <Link href="/invoices/new" className="mt-4 inline-block">
            <Button>
              <Plus className="h-4 w-4" />
              Buat Invoice Pertama
            </Button>
          </Link>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y divide-slate-100">
            {filtered.map((inv) => (
              <Link
                key={inv.id}
                href={`/invoices/${inv.id}`}
                className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {inv.invoiceNo}
                    </span>
                    <Badge variant={inv.isOverdue ? "danger" : STATUS_BADGE[inv.status]}>
                      {inv.isOverdue ? "Jatuh Tempo" : STATUS_LABEL[inv.status]}
                    </Badge>
                    {inv.docType === "QUOTATION" && (
                      <Badge variant="neutral">Penawaran</Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {inv.contact.companyName || inv.contact.name} · Terbit {inv.issueDate} · Tempo {inv.dueDate}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <div className="text-left sm:text-right">
                    <p className="text-sm font-bold tabular-nums text-slate-900">
                      {formatCurrency(inv.totalAmount)}
                    </p>
                    {inv.docType === "INVOICE" &&
                      Number(inv.balanceDue) > 0 &&
                      inv.status !== "VOID" && (
                        <p className="text-[11px] font-medium text-amber-700">
                          Sisa: {formatCurrency(inv.balanceDue)}
                        </p>
                      )}
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-300" />
                </div>
              </Link>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
