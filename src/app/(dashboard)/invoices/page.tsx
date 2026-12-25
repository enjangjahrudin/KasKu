import { Suspense } from "react";
import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { InvoicesListClient } from "./InvoicesListClient";

export const dynamic = "force-dynamic";

export default async function InvoicesPage() {
  const { business } = await requireBusinessContext();
  const today = new Date();
  const todayDateOnly = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );

  const invoices = await prisma.invoice.findMany({
    where: { businessId: business.id },
    include: { contact: { select: { name: true, companyName: true } } },
    orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
    take: 150,
  });

  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Memuat Invoice...</div>}>
      <InvoicesListClient
        initialInvoices={invoices.map((inv) => ({
          id: inv.id,
          docType: inv.docType,
          invoiceNo: inv.invoiceNo,
          status: inv.status,
          issueDate: inv.issueDate.toISOString().slice(0, 10),
          dueDate: inv.dueDate.toISOString().slice(0, 10),
          totalAmount: inv.totalAmount.toString(),
          balanceDue: inv.balanceDue.toString(),
          isOverdue:
            inv.docType === "INVOICE" &&
            (inv.status === "SENT" || inv.status === "PARTIAL") &&
            new Date(inv.dueDate) < todayDateOnly,
          contact: inv.contact,
        }))}
      />
    </Suspense>
  );
}
