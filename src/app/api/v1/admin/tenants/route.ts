import { prisma } from "@/server/db";
import { requireAuth } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireAuth(req);
    if (!user.isPlatformAdmin) {
      throw new AppError("FORBIDDEN", "Hanya Super-Admin platform yang dapat mengakses.", 403);
    }

    const tenants = await prisma.business.findMany({
      include: {
        _count: { select: { invoices: true, members: true, contacts: true } },
        members: {
          where: { role: "OWNER" },
          include: { user: { select: { fullName: true, email: true } } },
          take: 1,
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return okResponse(tenants);
  } catch (error) {
    return handleApiError(error);
  }
}
