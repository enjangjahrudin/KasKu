import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { appConfig } from "@/server/config/env";
import { prisma } from "@/server/db";
import {
  getSessionFromRequest,
  resolveActiveBusinessId,
} from "@/server/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionFromRequest();
  if (!session) {
    redirect("/login");
  }

  const requestedBizId = await resolveActiveBusinessId();
  const [memberships, dbUser] = await Promise.all([
    prisma.businessMember.findMany({
      where: { userId: session.sub, status: "ACTIVE" },
      include: {
        business: {
          select: {
            id: true,
            name: true,
            businessType: true,
            brandColor: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.user.findUnique({
      where: { id: session.sub },
      select: { isPlatformAdmin: true },
    }),
  ]);

  if (memberships.length === 0) {
    redirect("/onboarding");
  }

  const active =
    memberships.find((m) => m.businessId === requestedBizId) ?? memberships[0];

  const businesses = memberships.map((m) => ({
    id: m.business.id,
    name: m.business.name,
    businessType: m.business.businessType,
    brandColor: m.business.brandColor,
    role: m.role,
  }));

  return (
    <AppShell
      appName={appConfig.appName}
      user={{
        fullName: session.fullName || session.email,
        email: session.email,
        isPlatformAdmin: Boolean(dbUser?.isPlatformAdmin),
      }}
      activeBusiness={{
        id: active.business.id,
        name: active.business.name,
        businessType: active.business.businessType,
        brandColor: active.business.brandColor,
        role: active.role,
      }}
      businesses={businesses}
    >
      {children}
    </AppShell>
  );
}
