import { prisma } from "@/server/db";
import { writeAuditLog } from "@/server/lib/audit";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { updateMemberSchema } from "@/shared/schemas/phase2";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "members:manage");
    const body = await req.json();
    const input = updateMemberSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const target = await tx.businessMember.findFirst({
        where: { id, businessId: ctx.business.id },
      });
      if (!target) {
        throw new AppError("NOT_FOUND", "Anggota tidak ditemukan.", 404);
      }

      const willLoseOwner =
        target.role === "OWNER" &&
        target.status === "ACTIVE" &&
        (input.role !== "OWNER" || input.status !== "ACTIVE");

      if (willLoseOwner) {
        const activeOwners = await tx.businessMember.count({
          where: { businessId: ctx.business.id, role: "OWNER", status: "ACTIVE" },
        });
        if (activeOwners <= 1) {
          throw new AppError(
            "LAST_OWNER",
            "Tidak dapat menurunkan atau menonaktifkan OWNER terakhir pada bisnis ini.",
            409
          );
        }
      }

      const next = await tx.businessMember.update({
        where: { id: target.id },
        data: { role: input.role, status: input.status },
        include: {
          user: { select: { id: true, fullName: true, email: true, lastLoginAt: true } },
        },
      });

      await writeAuditLog(tx, {
        businessId: ctx.business.id,
        userId: ctx.user.id,
        action: "MEMBER_UPDATED",
        entityType: "BusinessMember",
        entityId: target.id,
        before: { role: target.role, status: target.status },
        after: { role: next.role, status: next.status },
      });

      return next;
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
    const ctx = await requireBusinessContext(req, "members:manage");

    await prisma.$transaction(async (tx) => {
      const target = await tx.businessMember.findFirst({
        where: { id, businessId: ctx.business.id },
      });
      if (!target) {
        throw new AppError("NOT_FOUND", "Anggota tidak ditemukan.", 404);
      }

      if (target.role === "OWNER" && target.status === "ACTIVE") {
        const activeOwners = await tx.businessMember.count({
          where: { businessId: ctx.business.id, role: "OWNER", status: "ACTIVE" },
        });
        if (activeOwners <= 1) {
          throw new AppError(
            "LAST_OWNER",
            "Tidak dapat menghapus OWNER terakhir pada bisnis ini.",
            409
          );
        }
      }

      await tx.businessMember.delete({ where: { id: target.id } });

      await writeAuditLog(tx, {
        businessId: ctx.business.id,
        userId: ctx.user.id,
        action: "MEMBER_REMOVED",
        entityType: "BusinessMember",
        entityId: target.id,
        before: { userId: target.userId, role: target.role },
      });
    });

    return okResponse({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
