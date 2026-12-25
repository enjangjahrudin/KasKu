import { prisma } from "@/server/db";
import { requireAuth } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { updateTenantPlanSchema } from "@/shared/schemas/phase3";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const user = await requireAuth(req);
    if (!user.isPlatformAdmin) {
      throw new AppError("FORBIDDEN", "Hanya Super-Admin platform yang dapat mengubah paket tenant.", 403);
    }
    const { planCode } = updateTenantPlanSchema.parse(await req.json());
    const updated = await prisma.business.update({
      where: { id },
      data: { planCode },
    });
    return okResponse(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
