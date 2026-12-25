import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { hasPermission } from "@/server/lib/rbac";
import { JournalsClient } from "./JournalsClient";

export const dynamic = "force-dynamic";

export default async function JournalsPage() {
  const ctx = await requireBusinessContext();
  const [journals, accounts] = await Promise.all([
    prisma.journalEntry.findMany({
      where: { businessId: ctx.business.id },
      include: {
        lines: {
          include: { account: { select: { code: true, name: true } } },
        },
        creator: { select: { fullName: true } },
      },
      orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
      take: 100,
    }),
    prisma.account.findMany({
      where: { businessId: ctx.business.id, isActive: true },
      select: { id: true, code: true, name: true },
      orderBy: { code: "asc" },
    }),
  ]);

  return (
    <JournalsClient
      canManageManual={hasPermission(ctx.role, "period:lock")}
      accounts={accounts}
      initialJournals={journals.map((j) => ({
        id: j.id,
        entryNo: j.entryNo,
        entryDate: j.entryDate.toISOString().slice(0, 10),
        referenceType: j.referenceType,
        memo: j.memo,
        status: j.status,
        totalDebit: j.totalDebit.toString(),
        totalCredit: j.totalCredit.toString(),
        creatorName: j.creator?.fullName ?? null,
        lines: j.lines.map((l) => ({
          id: l.id,
          accountCode: l.account.code,
          accountName: l.account.name,
          debit: l.debit.toString(),
          credit: l.credit.toString(),
          description: l.description,
        })),
      }))}
    />
  );
}
