import { Suspense } from "react";
import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { DeliveriesClient } from "./DeliveriesClient";

export const dynamic = "force-dynamic";

export default async function DeliveriesPage() {
  const { business } = await requireBusinessContext();
  const [deliveries, contacts, invoices] = await Promise.all([
    prisma.deliveryNote.findMany({
      where: { businessId: business.id },
      include: {
        contact: { select: { name: true, companyName: true } },
        invoice: { select: { invoiceNo: true } },
        _count: { select: { items: true } },
      },
      orderBy: [{ deliveryDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.contact.findMany({
      where: { businessId: business.id, isActive: true, type: { in: ["CUSTOMER", "BOTH"] } },
      select: { id: true, name: true, companyName: true, address: true },
      orderBy: { name: "asc" },
    }),
    prisma.invoice.findMany({
      where: { businessId: business.id, docType: "INVOICE", status: { not: "VOID" } },
      include: {
        contact: { select: { address: true } },
        items: { select: { productId: true, itemName: true, quantity: true, unit: true }, orderBy: { sortOrder: "asc" } },
      },
      orderBy: { issueDate: "desc" },
      take: 50,
    }),
  ]);

  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Memuat Surat Jalan...</div>}>
      <DeliveriesClient
        initialDeliveries={deliveries.map((d) => ({
          id: d.id,
          deliveryNo: d.deliveryNo,
          deliveryDate: d.deliveryDate.toISOString().slice(0, 10),
          status: d.status,
          driverName: d.driverName,
          vehicleNo: d.vehicleNo,
          invoiceNo: d.invoice?.invoiceNo ?? null,
          recipient: d.contact.companyName || d.contact.name,
          itemCount: d._count.items,
        }))}
        contacts={contacts}
        invoices={invoices.map((i) => ({
          id: i.id,
          invoiceNo: i.invoiceNo,
          contactId: i.contactId,
          address: i.contact.address,
          items: i.items.map((it) => ({
            productId: it.productId,
            itemName: it.itemName,
            quantity: it.quantity.toString(),
            unit: it.unit,
          })),
        }))}
      />
    </Suspense>
  );
}
