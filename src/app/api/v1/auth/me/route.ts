import { getPublicAppConfig } from "@/server/config/env";
import { prisma } from "@/server/db";
import { requireAuth, resolveActiveBusinessId } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireAuth(req);
    const requestedBusinessId = await resolveActiveBusinessId(req);

    const memberships = await prisma.businessMember.findMany({
      where: { userId: user.id, status: "ACTIVE" },
      include: {
        business: {
          select: {
            id: true,
            name: true,
            slug: true,
            businessType: true,
            brandColor: true,
            logoUrl: true,
            currency: true,
            enabledModulesJson: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const activeMembership =
      memberships.find((m) => m.businessId === requestedBusinessId) ??
      memberships[0] ??
      null;

    return okResponse({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
        isPlatformAdmin: user.isPlatformAdmin,
      },
      businesses: memberships.map((m) => ({
        ...m.business,
        role: m.role,
      })),
      activeBusinessId: activeMembership?.businessId ?? null,
      appConfig: getPublicAppConfig(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
