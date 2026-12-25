import { notFound } from "next/navigation";
import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { InvoiceDetailClient } from "./InvoiceDetailClient";

export const dynamic = "force-dynamic";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { business } = await requireBusinessContext();

  const [invoice, wallets] = await Promise.all([
    prisma.invoice.findFirst({
      where: { id, businessId: business.id },
      include: {
        contact: true,
        items: { orderBy: { sortOrder: "asc" } },
        paymentAllocations: {
          include: {
            payment: {
              include: { financialAccount: { select: { name: true } } },
            },
          },
          orderBy: { payment: { paymentDate: "desc" } },
        },
      },
    }),
    prisma.financialAccount.findMany({
      where: { businessId: business.id, isActive: true },
      select: { id: true, name: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  if (!invoice) notFound();

  return (
    <InvoiceDetailClient
      businessName={business.name}
      brandColor={business.brandColor}
      wallets={wallets}
      invoice={{
        id: invoice.id,
        docType: invoice.docType,
        invoiceNo: invoice.invoiceNo,
        status: invoice.status,
        issueDate: invoice.issueDate.toISOString().slice(0, 10),
        dueDate: invoice.dueDate.toISOString().slice(0, 10),
        subtotal: invoice.subtotal.toString(),
        discountAmount: invoice.discountAmount.toString(),
        taxAmount: invoice.taxAmount.toString(),
        withholdingAmount: invoice.withholdingAmount.toString(),
        shippingAmount: invoice.shippingAmount.toString(),
        totalAmount: invoice.totalAmount.toString(),
        paidAmount: invoice.paidAmount.toString(),
        balanceDue: invoice.balanceDue.toString(),
        publicToken: invoice.publicToken,
        emeteraiSerial: invoice.emeteraiSerial,
        currency: invoice.currency,
        notes: invoice.notes,
        terms: invoice.terms,
        voidReason: invoice.voidReason,
        contact: invoice.contact,
        items: invoice.items.map((it) => ({
          id: it.id,
          itemName: it.itemName,
          description: it.description,
          quantity: it.quantity.toString(),
          unit: it.unit,
          unitPrice: it.unitPrice.toString(),
          discountAmount: it.discountAmount.toString(),
          taxAmount: it.taxAmount.toString(),
          lineTotal: it.lineTotal.toString(),
        })),
        payments: invoice.paymentAllocations.map((a) => ({
          id: a.payment.id,
          paymentNo: a.payment.paymentNo,
          paymentDate: a.payment.paymentDate.toISOString().slice(0, 10),
          amount: a.payment.amount.toString(),
          withholdingTaxAmount: a.payment.withholdingTaxAmount.toString(),
          method: a.payment.method,
          status: a.payment.status,
          walletName: a.payment.financialAccount.name,
        })),
      }}
    />
  );
}
