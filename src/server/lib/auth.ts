import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { Business, BusinessMember, MemberRole, User } from "@prisma/client";
import { appConfig } from "../config/env";
import { prisma } from "../db";
import { AppError } from "./errors";
import { assertPermission, type Permission } from "./rbac";
import { hashApiKey } from "../modules/webhooks/dispatcher";

export const SESSION_COOKIE_NAME = "kasku_session";
export const ACTIVE_BUSINESS_COOKIE_NAME = "kasku_business_id";
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 hari

export interface SessionPayload {
  sub: string;
  email: string;
  fullName: string;
}

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(appConfig.authSecret);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    email: payload.email,
    fullName: payload.fullName,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SEC}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
    });
    if (!payload.sub || typeof payload.email !== "string") return null;
    return {
      sub: payload.sub,
      email: payload.email,
      fullName: typeof payload.fullName === "string" ? payload.fullName : "",
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  });
}

export async function setActiveBusinessCookie(businessId: string) {
  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_BUSINESS_COOKIE_NAME, businessId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearAuthCookies() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete(ACTIVE_BUSINESS_COOKIE_NAME);
}

export async function getSessionFromRequest(
  req?: Request
): Promise<SessionPayload | null> {
  // 1. Dukung Bearer token untuk klien mobile / API
  if (req) {
    const authHeader = req.headers.get("authorization");
    if (authHeader?.toLowerCase().startsWith("bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token) return verifySessionToken(token);
    }
  }

  // 2. Fallback ke HttpOnly cookie untuk Web & PWA
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireAuth(req?: Request): Promise<User> {
  const session = await getSessionFromRequest(req);
  if (!session) {
    throw new AppError("UNAUTHORIZED", "Silakan masuk terlebih dahulu.", 401);
  }

  const user = await prisma.user.findUnique({
    where: { id: session.sub },
  });

  if (!user || !user.isActive) {
    throw new AppError(
      "UNAUTHORIZED",
      "Sesi tidak valid atau akun dinonaktifkan.",
      401
    );
  }

  return user;
}

export interface BusinessContext {
  user: User;
  business: Business;
  membership: BusinessMember;
  role: MemberRole;
}

export async function resolveActiveBusinessId(
  req?: Request
): Promise<string | null> {
  if (req) {
    const headerBizId = req.headers.get("x-business-id")?.trim();
    if (headerBizId) return headerBizId;
  }
  const cookieStore = await cookies();
  return cookieStore.get(ACTIVE_BUSINESS_COOKIE_NAME)?.value ?? null;
}

export async function requireBusinessContext(
  req?: Request,
  permission?: Permission
): Promise<BusinessContext> {
  // Dukungan autentikasi Open API Key (X-API-Key) untuk integrasi POS / e-Commerce
  if (req) {
    const rawApiKey = req.headers.get("x-api-key")?.trim();
    if (rawApiKey) {
      const keyHash = hashApiKey(rawApiKey);
      const apiKey = await prisma.apiKey.findUnique({
        where: { keyHash },
        include: { business: true, creator: true },
      });
      if (!apiKey || !apiKey.isActive) {
        throw new AppError("UNAUTHORIZED", "API Key tidak valid atau telah dicabut.", 401);
      }
      await prisma.apiKey
        .update({ where: { id: apiKey.id }, data: { lastUsedAt: new Date() } })
        .catch(() => {});

      const role: MemberRole = "FINANCE";
      if (permission) {
        assertPermission(role, permission);
      }
      return {
        user: apiKey.creator,
        business: apiKey.business,
        membership: {
          id: apiKey.id,
          businessId: apiKey.businessId,
          userId: apiKey.createdBy,
          role,
          status: "ACTIVE",
          createdAt: apiKey.createdAt,
          updatedAt: apiKey.createdAt,
        },
        role,
      };
    }
  }

  const user = await requireAuth(req);
  const requestedBizId = await resolveActiveBusinessId(req);

  let membership: (BusinessMember & { business: Business }) | null = null;

  if (requestedBizId) {
    membership = await prisma.businessMember.findFirst({
      where: {
        userId: user.id,
        businessId: requestedBizId,
        status: "ACTIVE",
      },
      include: { business: true },
    });
  }

  if (!membership) {
    membership = await prisma.businessMember.findFirst({
      where: {
        userId: user.id,
        status: "ACTIVE",
      },
      include: { business: true },
      orderBy: { createdAt: "asc" },
    });
  }

  if (!membership) {
    throw new AppError(
      "NO_BUSINESS",
      "Anda belum memiliki workspace bisnis aktif. Selesaikan onboarding terlebih dahulu.",
      404
    );
  }

  if (permission) {
    assertPermission(membership.role, permission);
  }

  return {
    user,
    business: membership.business,
    membership,
    role: membership.role,
  };
}
