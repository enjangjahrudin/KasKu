import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { updateRecurringSchema } from "@/shared/schemas/phase2";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "invoices:write");
    const existing = await prisma.recurringInvoice.findFirst({
      where: { id, businessId: ctx.business.id },
    });
    if (!existing) {
      throw new AppError("NOT_FOUND", "Jadwal invoice berulang tidak ditemukan.", 404);
    }

    const body = await req.json();
    const { isActive } = updateRecurringSchema.parse(body);
    const updated = await prisma.recurringInvoice.update({
      where: { id: existing.id },
      data: { isActive },
    });
    return okResponse(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "invoices:void");
    const existing = await prisma.recurringInvoice.findFirst({
      where: { id, businessId: ctx.business.id },
    });
    if (!existing) {
      throw new AppError("NOT_FOUND", "Jadwal invoice berulang tidak ditemukan.", 404);
    }
    await prisma.recurringInvoice.delete({ where: { id: existing.id } });
    return okResponse({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
