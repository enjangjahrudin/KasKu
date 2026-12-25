import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { costCenterSchema } from "@/shared/schemas/master";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req);
    const items = await prisma.costCenter.findMany({
      where: { businessId: ctx.business.id, isActive: true },
      orderBy: { code: "asc" },
    });
    return okResponse(items);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "business:settings");
    const body = await req.json();
    const input = costCenterSchema.parse(body);

    const created = await prisma.costCenter.create({
      data: {
        businessId: ctx.business.id,
        type: input.type,
        code: input.code.toUpperCase(),
        name: input.name,
        budgetAmount:
          input.budgetAmount && Number(input.budgetAmount) > 0
            ? input.budgetAmount
            : null,
        isActive: true,
      },
    });
    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
