import { Suspense } from "react";
import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { listFinancialAccountsWithBalances } from "@/server/modules/cashbook/service";
import { CashbookClient } from "./CashbookClient";

export const dynamic = "force-dynamic";

export default async function CashbookPage() {
  const { business } = await requireBusinessContext();
  const [wallets, txs, accounts] = await Promise.all([
    listFinancialAccountsWithBalances(business.id),
    prisma.cashTransaction.findMany({
      where: { businessId: business.id },
      include: {
        fromFinancialAccount: { select: { id: true, name: true } },
        toFinancialAccount: { select: { id: true, name: true } },
        counterpartAccount: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ txDate: "desc" }, { createdAt: "desc" }],
      take: 100,
    }),
    prisma.account.findMany({
      where: { businessId: business.id, isActive: true },
      select: { id: true, code: true, name: true, category: true },
      orderBy: { code: "asc" },
    }),
  ]);

  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Memuat Kas &amp; Bank...</div>}>
      <CashbookClient
        initialWallets={wallets.map((w) => ({
          id: w.id,
          name: w.name,
          walletType: w.walletType,
          bankName: w.bankName,
          accountNumber: w.accountNumber,
          currentBalance: w.currentBalance,
        }))}
        initialTxs={txs.map((t) => ({
          id: t.id,
          txNo: t.txNo,
          txType: t.txType,
          txDate: t.txDate.toISOString().slice(0, 10),
          amount: t.amount.toString(),
          description: t.description,
          status: t.status,
          fromFinancialAccount: t.fromFinancialAccount,
          toFinancialAccount: t.toFinancialAccount,
          counterpartAccount: t.counterpartAccount,
        }))}
        accounts={accounts}
      />
    </Suspense>
  );
}
