import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { createDeliveryNote } from "@/server/modules/deliveries/service";
import { createDeliveryNoteSchema } from "@/shared/schemas/phase2b";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "invoices:read");
    const rows = await prisma.deliveryNote.findMany({
      where: { businessId: ctx.business.id },
      include: {
        contact: { select: { id: true, name: true, companyName: true } },
        invoice: { select: { id: true, invoiceNo: true } },
        items: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: [{ deliveryDate: "desc" }, { createdAt: "desc" }],
      take: 150,
    });
    return okResponse(rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "invoices:write");
    const input = createDeliveryNoteSchema.parse(await req.json());
    return okResponse(await createDeliveryNote(ctx, input), 201);
  } catch (error) {
    return handleApiError(error);
  }
}
