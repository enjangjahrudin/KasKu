import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError } from "@/server/lib/errors";
import { generatePaymentReceiptPdf } from "@/server/modules/pdf/generator";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "payments:read");

    const payment = await prisma.payment.findFirst({
      where: { id, businessId: ctx.business.id },
      include: {
        contact: { select: { name: true, companyName: true } },
        financialAccount: { select: { name: true } },
        allocations: {
          include: {
            invoice: { select: { invoiceNo: true } },
            expense: { select: { expenseNo: true, description: true } },
          },
        },
      },
    });

    if (!payment) {
      throw new AppError("NOT_FOUND", "Data pembayaran tidak ditemukan.", 404);
    }

    const pdfBytes = await generatePaymentReceiptPdf(
      {
        paymentNo: payment.paymentNo,
        paymentDate: payment.paymentDate,
        amount: payment.amount.toString(),
        withholdingTaxAmount: payment.withholdingTaxAmount.toString(),
        method: payment.method,
        referenceNo: payment.referenceNo,
        notes: payment.notes,
        contactName: payment.contact?.companyName || payment.contact?.name || "-",
        walletName: payment.financialAccount.name,
        allocations: payment.allocations.map((a) => ({
          label: a.invoice?.invoiceNo || a.expense?.expenseNo || "Tagihan",
          amount: a.allocatedAmount.toString(),
        })),
      },
      {
        name: ctx.business.name,
        address: ctx.business.address,
        phone: ctx.business.phone,
        email: ctx.business.email,
        brandColor: ctx.business.brandColor,
      }
    );

    const fileName = `${payment.paymentNo.replace(/[/\\:*?"<>|]/g, "-")}.pdf`;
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
