import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { ReconcileClient } from "./ReconcileClient";

export const dynamic = "force-dynamic";

export default async function ReconcilePage() {
  const { business } = await requireBusinessContext();
  const wallets = await prisma.financialAccount.findMany({
    where: { businessId: business.id, isActive: true },
    select: { id: true, name: true },
    orderBy: { createdAt: "asc" },
  });

  return <ReconcileClient wallets={wallets} />;
}
