import { prisma } from "@/server/db";
import { requireAuth, setActiveBusinessCookie } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { switchBusinessSchema } from "@/shared/schemas/business";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const user = await requireAuth(req);
    const body = await req.json();
    const { businessId } = switchBusinessSchema.parse(body);

    const membership = await prisma.businessMember.findFirst({
      where: {
        userId: user.id,
        businessId,
        status: "ACTIVE",
      },
      include: {
        business: {
          select: { id: true, name: true, slug: true, businessType: true },
        },
      },
    });

    if (!membership) {
      throw new AppError(
        "FORBIDDEN",
        "Anda tidak memiliki akses ke workspace bisnis tersebut.",
        403
      );
    }

    await setActiveBusinessCookie(membership.businessId);
    return okResponse({
      activeBusinessId: membership.businessId,
      business: membership.business,
      role: membership.role,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
