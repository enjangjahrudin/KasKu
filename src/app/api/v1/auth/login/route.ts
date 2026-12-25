import { prisma } from "@/server/db";
import {
  setActiveBusinessCookie,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { loginSchema } from "@/shared/schemas/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = loginSchema.parse(body);
    const email = input.email.toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        memberships: {
          where: { status: "ACTIVE" },
          include: {
            business: {
              select: {
                id: true,
                name: true,
                slug: true,
                businessType: true,
                brandColor: true,
                logoUrl: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new AppError(
        "INVALID_CREDENTIALS",
        "Email atau password tidak sesuai.",
        401
      );
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError(
        "INVALID_CREDENTIALS",
        "Email atau password tidak sesuai.",
        401
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = await signSessionToken({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
    });
    await setSessionCookie(token);

    const activeBusiness = user.memberships[0]?.business ?? null;
    if (activeBusiness) {
      await setActiveBusinessCookie(activeBusiness.id);
    }

    return okResponse({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
      },
      businesses: user.memberships.map((m) => ({
        ...m.business,
        role: m.role,
      })),
      activeBusinessId: activeBusiness?.id ?? null,
      token,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
