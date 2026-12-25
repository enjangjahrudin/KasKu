import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError } from "@/server/lib/errors";
import { generatePurchaseOrderPdf } from "@/server/modules/pdf/generator";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "expenses:read");
    const po = await prisma.purchaseOrder.findFirst({
      where: { id, businessId: ctx.business.id },
      include: { contact: true, items: { orderBy: { sortOrder: "asc" } } },
    });
    if (!po) throw new AppError("NOT_FOUND", "Purchase Order tidak ditemukan.", 404);

    const pdfBytes = await generatePurchaseOrderPdf(
      {
        poNo: po.poNo,
        status: po.status,
        orderDate: po.orderDate,
        expectedDate: po.expectedDate,
        subtotal: po.subtotal.toString(),
        taxAmount: po.taxAmount.toString(),
        totalAmount: po.totalAmount.toString(),
        notes: po.notes,
        supplier: po.contact,
        items: po.items.map((it) => ({
          itemName: it.itemName,
          quantity: it.quantity.toString(),
          unit: it.unit,
          unitPrice: it.unitPrice.toString(),
          lineTotal: it.lineTotal.toString(),
        })),
      },
      { name: ctx.business.name, brandColor: ctx.business.brandColor }
    );

    const fname = `${po.poNo.replace(/[/\\:*?"<>|]/g, "-")}.pdf`;
    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${fname}"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
