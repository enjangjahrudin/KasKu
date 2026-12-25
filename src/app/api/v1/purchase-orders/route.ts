import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { createPurchaseOrder } from "@/server/modules/purchases/service";
import { createPurchaseOrderSchema } from "@/shared/schemas/phase2b";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "expenses:read");
    const rows = await prisma.purchaseOrder.findMany({
      where: { businessId: ctx.business.id },
      include: {
        contact: { select: { id: true, name: true, companyName: true } },
        items: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: [{ orderDate: "desc" }, { createdAt: "desc" }],
      take: 150,
    });
    return okResponse(rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "expenses:write");
    const body = await req.json();
    const input = createPurchaseOrderSchema.parse(body);
    const created = await createPurchaseOrder(ctx, input);
    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
