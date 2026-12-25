import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";

export const dynamic = "force-dynamic";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "business:settings");
    const existing = await prisma.apiKey.findFirst({
      where: { id, businessId: ctx.business.id },
    });
    if (!existing) throw new AppError("NOT_FOUND", "API Key tidak ditemukan.", 404);

    await prisma.apiKey.update({
      where: { id: existing.id },
      data: { isActive: false },
    });
    return okResponse({ revoked: true });
  } catch (error) {
    return handleApiError(error);
  }
}
