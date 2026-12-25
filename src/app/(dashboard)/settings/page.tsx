import { appConfig } from "@/server/config/env";
import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { hasPermission } from "@/server/lib/rbac";
import { SettingsClient } from "./SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const ctx = await requireBusinessContext();
  const { business } = ctx;
  const settings = (business.settingsJson ?? {}) as Record<string, unknown>;

  const [accounts, taxes, costCenters, members, auditLogs] = await Promise.all([
    prisma.account.findMany({
      where: { businessId: business.id, isActive: true },
      select: { id: true, code: true, name: true, category: true, isSystem: true },
      orderBy: { code: "asc" },
    }),
    prisma.taxRate.findMany({
      where: { businessId: business.id, isActive: true },
      select: { id: true, name: true, rate: true, taxType: true },
      orderBy: { name: "asc" },
    }),
    prisma.costCenter.findMany({
      where: { businessId: business.id, isActive: true },
      select: { id: true, code: true, name: true, type: true },
      orderBy: { code: "asc" },
    }),
    prisma.businessMember.findMany({
      where: { businessId: business.id },
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.auditLog.findMany({
      where: { businessId: business.id },
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return (
    <SettingsClient
      business={{
        name: business.name,
        businessType: business.businessType,
        phone: business.phone,
        email: business.email,
        address: business.address,
        npwp: business.npwp,
        brandColor: business.brandColor,
        lockDate: business.lockDate ? business.lockDate.toISOString().slice(0, 10) : null,
        invoiceFooterNote:
          typeof settings.invoiceFooterNote === "string" ? settings.invoiceFooterNote : "",
      }}
      accounts={accounts}
      initialTaxes={taxes.map((t) => ({ ...t, rate: t.rate.toString() }))}
      initialCostCenters={costCenters}
      initialMembers={members.map((m) => ({
        id: m.id,
        role: m.role,
        status: m.status,
        user: m.user,
      }))}
      auditLogs={auditLogs.map((l) => ({
        id: l.id,
        action: l.action,
        entityType: l.entityType,
        createdAt: l.createdAt.toISOString().replace("T", " ").slice(0, 16),
        actorName: l.user?.fullName || l.user?.email || "Sistem / Webhook",
      }))}
      paymentGatewayProvider={appConfig.paymentGatewayProvider}
      canManageMembers={hasPermission(ctx.role, "members:manage")}
      appMode={appConfig.appMode}
      planCode={business.planCode}
      isPlatformAdmin={ctx.user.isPlatformAdmin}
    />
  );
}
