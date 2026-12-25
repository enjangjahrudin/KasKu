import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req);
    const url = new URL(req.url);
    const category = url.searchParams.get("category")?.trim();

    const accounts = await prisma.account.findMany({
      where: {
        businessId: ctx.business.id,
        isActive: true,
        ...(category
          ? {
              category: category as
                | "ASSET"
                | "LIABILITY"
                | "EQUITY"
                | "REVENUE"
                | "COGS"
                | "EXPENSE",
            }
          : {}),
      },
      orderBy: { code: "asc" },
    });

    return okResponse(accounts);
  } catch (error) {
    return handleApiError(error);
  }
}
