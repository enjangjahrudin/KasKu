import type { Prisma } from "@prisma/client";
import { prisma } from "@/server/db";
import { writeAuditLog } from "@/server/lib/audit";
import { requireBusinessContext } from "@/server/lib/auth";
import { parseDateOnly } from "@/server/lib/dates";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { updateBusinessSettingsSchema } from "@/shared/schemas/master";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req);
    return okResponse(ctx.business);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "business:settings");
    const body = await req.json();
    const input = updateBusinessSettingsSchema.parse(body);

    const prevSettings = (ctx.business.settingsJson ?? {}) as Record<string, unknown>;
    const nextSettings = {
      ...prevSettings,
      ...(input.invoiceFooterNote !== undefined
        ? { invoiceFooterNote: input.invoiceFooterNote }
        : {}),
      ...(input.defaultPaymentTermsDays !== undefined
        ? { defaultPaymentTermsDays: input.defaultPaymentTermsDays }
        : {}),
    };

    const updated = await prisma.$transaction(async (tx) => {
      const biz = await tx.business.update({
        where: { id: ctx.business.id },
        data: {
          name: input.name,
          phone: input.phone || null,
          email: input.email || null,
          address: input.address || null,
          npwp: input.npwp || null,
          ...(input.brandColor ? { brandColor: input.brandColor } : {}),
          ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl || null } : {}),
          ...(input.signatureUrl !== undefined
            ? { signatureUrl: input.signatureUrl || null }
            : {}),
          ...(input.lockDate !== undefined
            ? { lockDate: input.lockDate ? parseDateOnly(input.lockDate) : null }
            : {}),
          settingsJson: nextSettings as Prisma.InputJsonValue,
        },
      });

      await writeAuditLog(tx, {
        businessId: ctx.business.id,
        userId: ctx.user.id,
        action: "BUSINESS_UPDATED",
        entityType: "Business",
        entityId: ctx.business.id,
        after: { name: biz.name, lockDate: biz.lockDate },
      });

      return biz;
    });

    return okResponse(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
