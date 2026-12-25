import { redirect } from "next/navigation";
import { appConfig } from "@/server/config/env";
import { prisma } from "@/server/db";
import { requireAuth } from "@/server/lib/auth";
import { AdminTenantsClient } from "./AdminTenantsClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await requireAuth();
  if (!user.isPlatformAdmin) {
    redirect("/dashboard");
  }

  const businesses = await prisma.business.findMany({
    include: {
      _count: { select: { invoices: true, members: true } },
      members: {
        where: { role: "OWNER" },
        include: { user: { select: { email: true } } },
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <AdminTenantsClient
      appMode={appConfig.appMode}
      initialTenants={businesses.map((b) => ({
        id: b.id,
        name: b.name,
        slug: b.slug,
        businessType: b.businessType,
        planCode: b.planCode,
        createdAt: b.createdAt.toISOString().slice(0, 10),
        ownerEmail: b.members[0]?.user.email || "-",
        invoiceCount: b._count.invoices,
        memberCount: b._count.members,
      }))}
    />
  );
}
