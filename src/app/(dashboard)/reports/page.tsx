import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { getMonthRange } from "@/server/lib/dates";
import { ReportsClient } from "./ReportsClient";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const { business } = await requireBusinessContext();
  const range = getMonthRange();
  const [costCenters, accounts] = await Promise.all([
    prisma.costCenter.findMany({
      where: { businessId: business.id, isActive: true },
      select: { id: true, code: true, name: true },
      orderBy: { code: "asc" },
    }),
    prisma.account.findMany({
      where: { businessId: business.id, isActive: true },
      select: { id: true, code: true, name: true },
      orderBy: { code: "asc" },
    }),
  ]);

  return (
    <ReportsClient
      defaultFrom={range.from}
      defaultTo={range.to}
      costCenters={costCenters}
      accounts={accounts}
    />
  );
}
