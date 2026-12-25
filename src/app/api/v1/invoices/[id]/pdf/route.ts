import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError } from "@/server/lib/errors";
import { generateInvoicePdf } from "@/server/modules/pdf/generator";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "invoices:read");

    const [invoice, bankAccounts] = await Promise.all([
      prisma.invoice.findFirst({
        where: { id, businessId: ctx.business.id },
        include: {
          contact: true,
          items: { orderBy: { sortOrder: "asc" } },
        },
      }),
      prisma.financialAccount.findMany({
        where: { businessId: ctx.business.id, showOnInvoice: true, isActive: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    if (!invoice) {
      throw new AppError("NOT_FOUND", "Invoice tidak ditemukan.", 404);
    }

    const pdfBytes = await generateInvoicePdf(
      {
        docType: invoice.docType,
        invoiceNo: invoice.invoiceNo,
        status: invoice.status,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        subtotal: invoice.subtotal.toString(),
        discountAmount: invoice.discountAmount.toString(),
        taxAmount: invoice.taxAmount.toString(),
        withholdingAmount: invoice.withholdingAmount.toString(),
        shippingAmount: invoice.shippingAmount.toString(),
        totalAmount: invoice.totalAmount.toString(),
        paidAmount: invoice.paidAmount.toString(),
        balanceDue: invoice.balanceDue.toString(),
        notes: invoice.notes,
        terms: invoice.terms,
        emeteraiSerial: invoice.emeteraiSerial,
        currency: invoice.currency,
        contact: invoice.contact,
        items: invoice.items.map((it) => ({
          itemName: it.itemName,
          description: it.description,
          quantity: it.quantity.toString(),
          unit: it.unit,
          unitPrice: it.unitPrice.toString(),
          discountAmount: it.discountAmount.toString(),
          lineTotal: it.lineTotal.toString(),
        })),
      },
      {
        name: ctx.business.name,
        address: ctx.business.address,
        phone: ctx.business.phone,
        email: ctx.business.email,
        npwp: ctx.business.npwp,
        brandColor: ctx.business.brandColor,
      },
      bankAccounts
    );

    const fileName = `${invoice.invoiceNo.replace(/[/\\:*?"<>|]/g, "-")}.pdf`;
    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
