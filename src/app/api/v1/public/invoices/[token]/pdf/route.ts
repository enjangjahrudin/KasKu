import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { AppError, handleApiError } from "@/server/lib/errors";
import { generateInvoicePdf } from "@/server/modules/pdf/generator";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const invoice = await prisma.invoice.findUnique({
      where: { publicToken: token },
      include: {
        contact: true,
        business: true,
        items: { orderBy: { sortOrder: "asc" } },
      },
    });

    if (!invoice) {
      throw new AppError("NOT_FOUND", "Tautan invoice tidak ditemukan.", 404);
    }

    const bankAccounts = await prisma.financialAccount.findMany({
      where: {
        businessId: invoice.businessId,
        showOnInvoice: true,
        isActive: true,
      },
      orderBy: { createdAt: "asc" },
    });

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
        name: invoice.business.name,
        address: invoice.business.address,
        phone: invoice.business.phone,
        email: invoice.business.email,
        npwp: invoice.business.npwp,
        brandColor: invoice.business.brandColor,
      },
      bankAccounts
    );

    const fileName = `${invoice.invoiceNo.replace(/[/\\:*?"<>|]/g, "-")}.pdf`;
    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-Robots-Tag": "noindex, nofollow",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
