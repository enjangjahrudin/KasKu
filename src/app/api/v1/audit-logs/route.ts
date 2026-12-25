import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "audit:read");
    const url = new URL(req.url);
    const action = url.searchParams.get("action")?.trim();
    const entityType = url.searchParams.get("entityType")?.trim();

    const logs = await prisma.auditLog.findMany({
      where: {
        businessId: ctx.business.id,
        ...(action ? { action: { contains: action, mode: "insensitive" } } : {}),
        ...(entityType ? { entityType } : {}),
      },
      include: {
        user: { select: { fullName: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return okResponse(logs);
  } catch (error) {
    return handleApiError(error);
  }
}
