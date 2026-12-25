import { appConfig } from "@/server/config/env";
import { prisma } from "@/server/db";
import {
  hashPassword,
  setSessionCookie,
  signSessionToken,
} from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { registerSchema } from "@/shared/schemas/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = registerSchema.parse(body);
    const email = input.email.toLowerCase();

    const userCount = await prisma.user.count();
    const isInitialBootstrap = userCount === 0;

    if (
      appConfig.appMode === "single_tenant" &&
      !appConfig.allowPublicSignup &&
      !isInitialBootstrap
    ) {
      throw new AppError(
        "SIGNUP_DISABLED",
        "Registrasi publik dinonaktifkan pada mode single-tenant. Hubungi administrator untuk undangan.",
        403
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError(
        "EMAIL_EXISTS",
        "Email ini sudah terdaftar. Silakan masuk.",
        409
      );
    }

    const passwordHash = await hashPassword(input.password);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName: input.fullName,
        phone: input.phone || null,
        isPlatformAdmin: isInitialBootstrap,
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        createdAt: true,
      },
    });

    const token = await signSessionToken({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
    });
    await setSessionCookie(token);

    return okResponse({ user, token }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
