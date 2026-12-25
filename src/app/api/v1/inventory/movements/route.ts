import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "products:read");
    const url = new URL(req.url);
    const productId = url.searchParams.get("productId")?.trim();

    const movements = await prisma.stockMovement.findMany({
      where: {
        businessId: ctx.business.id,
        ...(productId ? { productId } : {}),
      },
      include: {
        product: { select: { name: true, sku: true, unit: true } },
      },
      orderBy: [{ movementDate: "desc" }, { createdAt: "desc" }],
      take: 150,
    });
    return okResponse(movements);
  } catch (error) {
    return handleApiError(error);
  }
}
