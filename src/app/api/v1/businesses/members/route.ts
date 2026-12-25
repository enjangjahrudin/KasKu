import { prisma } from "@/server/db";
import { writeAuditLog } from "@/server/lib/audit";
import { hashPassword, requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { inviteMemberSchema } from "@/shared/schemas/phase2";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "business:settings");
    const members = await prisma.businessMember.findMany({
      where: { businessId: ctx.business.id },
      include: {
        user: {
          select: { id: true, fullName: true, email: true, phone: true, lastLoginAt: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    return okResponse(members);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "members:manage");
    const body = await req.json();
    const input = inviteMemberSchema.parse(body);
    const email = input.email.toLowerCase();

    const created = await prisma.$transaction(async (tx) => {
      let user = await tx.user.findUnique({ where: { email } });

      if (!user) {
        if (!input.password || input.password.length < 8) {
          throw new AppError(
            "PASSWORD_REQUIRED",
            "Password minimal 8 karakter wajib diisi untuk akun pengguna baru.",
            400
          );
        }
        const passwordHash = await hashPassword(input.password);
        user = await tx.user.create({
          data: {
            email,
            fullName: input.fullName,
            passwordHash,
            isActive: true,
          },
        });
      }

      const existingMember = await tx.businessMember.findUnique({
        where: {
          businessId_userId: {
            businessId: ctx.business.id,
            userId: user.id,
          },
        },
      });
      if (existingMember) {
        throw new AppError(
          "ALREADY_MEMBER",
          "Pengguna ini sudah terdaftar sebagai anggota bisnis.",
          409
        );
      }

      const member = await tx.businessMember.create({
        data: {
          businessId: ctx.business.id,
          userId: user.id,
          role: input.role,
          status: "ACTIVE",
        },
        include: {
          user: {
            select: { id: true, fullName: true, email: true, phone: true, lastLoginAt: true },
          },
        },
      });

      await writeAuditLog(tx, {
        businessId: ctx.business.id,
        userId: ctx.user.id,
        action: "MEMBER_ADDED",
        entityType: "BusinessMember",
        entityId: member.id,
        after: { email, role: input.role },
      });

      return member;
    });

    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
