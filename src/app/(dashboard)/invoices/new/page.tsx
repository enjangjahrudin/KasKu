import { Suspense } from "react";
import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { InvoiceBuilderClient } from "./InvoiceBuilderClient";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage() {
  const { business } = await requireBusinessContext();
  const settings = (business.settingsJson ?? {}) as Record<string, unknown>;

  const [contacts, products, taxRates, costCenters, bankAccounts] =
    await Promise.all([
      prisma.contact.findMany({
        where: {
          businessId: business.id,
          isActive: true,
          type: { in: ["CUSTOMER", "BOTH"] },
        },
        select: { id: true, name: true, companyName: true, paymentTermDays: true },
        orderBy: { name: "asc" },
      }),
      prisma.product.findMany({
        where: { businessId: business.id, isActive: true },
        select: {
          id: true,
          name: true,
          description: true,
          unit: true,
          sellPrice: true,
          defaultTaxRateId: true,
        },
        orderBy: { name: "asc" },
      }),
      prisma.taxRate.findMany({
        where: { businessId: business.id, isActive: true },
        select: { id: true, name: true, rate: true, taxType: true },
        orderBy: { name: "asc" },
      }),
      prisma.costCenter.findMany({
        where: { businessId: business.id, isActive: true },
        select: { id: true, code: true, name: true },
        orderBy: { code: "asc" },
      }),
      prisma.financialAccount.findMany({
        where: { businessId: business.id, showOnInvoice: true, isActive: true },
        select: {
          id: true,
          name: true,
          bankName: true,
          accountNumber: true,
          accountHolder: true,
        },
        orderBy: { createdAt: "asc" },
      }),
    ]);

  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Memuat Builder...</div>}>
      <InvoiceBuilderClient
        businessName={business.name}
        businessAddress={business.address}
        businessBrandColor={business.brandColor}
        defaultFooterNote={
          typeof settings.invoiceFooterNote === "string"
            ? settings.invoiceFooterNote
            : "Terima kasih atas kerja sama Anda."
        }
        initialContacts={contacts}
        products={products.map((p) => ({
          ...p,
          sellPrice: p.sellPrice.toString(),
        }))}
        taxRates={taxRates.map((t) => ({ ...t, rate: t.rate.toString() }))}
        costCenters={costCenters}
        bankAccounts={bankAccounts}
      />
    </Suspense>
  );
}
