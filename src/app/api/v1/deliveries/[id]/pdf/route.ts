import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError } from "@/server/lib/errors";
import { generateDeliveryNotePdf } from "@/server/modules/pdf/generator";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "invoices:read");
    const dn = await prisma.deliveryNote.findFirst({
      where: { id, businessId: ctx.business.id },
      include: {
        contact: true,
        invoice: { select: { invoiceNo: true } },
        items: { orderBy: { sortOrder: "asc" } },
      },
    });
    if (!dn) throw new AppError("NOT_FOUND", "Surat Jalan tidak ditemukan.", 404);

    const pdfBytes = await generateDeliveryNotePdf(
      {
        deliveryNo: dn.deliveryNo,
        deliveryDate: dn.deliveryDate,
        invoiceNo: dn.invoice?.invoiceNo ?? null,
        driverName: dn.driverName,
        vehicleNo: dn.vehicleNo,
        shippingAddress: dn.shippingAddress,
        notes: dn.notes,
        recipient: dn.contact,
        items: dn.items.map((it) => ({
          itemName: it.itemName,
          quantity: it.quantity.toString(),
          unit: it.unit,
          notes: it.notes,
        })),
      },
      { name: ctx.business.name, brandColor: ctx.business.brandColor }
    );

    const fname = `${dn.deliveryNo.replace(/[/\\:*?"<>|]/g, "-")}.pdf`;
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
