import { Suspense } from "react";
import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { ExpensesClient } from "./ExpensesClient";

export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  const { business } = await requireBusinessContext();
  const [expenses, expenseAccounts, wallets, contacts, taxRates] =
    await Promise.all([
      prisma.expense.findMany({
        where: { businessId: business.id },
        include: {
          expenseAccount: { select: { id: true, code: true, name: true } },
          financialAccount: { select: { id: true, name: true } },
          contact: { select: { id: true, name: true, companyName: true } },
        },
        orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
        take: 100,
      }),
      prisma.account.findMany({
        where: {
          businessId: business.id,
          isActive: true,
          category: { in: ["EXPENSE", "COGS"] },
        },
        select: { id: true, code: true, name: true },
        orderBy: { code: "asc" },
      }),
      prisma.financialAccount.findMany({
        where: { businessId: business.id, isActive: true },
        select: { id: true, name: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.contact.findMany({
        where: {
          businessId: business.id,
          isActive: true,
          type: { in: ["SUPPLIER", "BOTH"] },
        },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.taxRate.findMany({
        where: { businessId: business.id, isActive: true, taxType: "ADDITIVE" },
        select: { id: true, name: true, rate: true },
        orderBy: { name: "asc" },
      }),
    ]);

  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Memuat Biaya...</div>}>
      <ExpensesClient
        initialExpenses={expenses.map((e) => ({
          id: e.id,
          expenseNo: e.expenseNo,
          expenseDate: e.expenseDate.toISOString().slice(0, 10),
          dueDate: e.dueDate ? e.dueDate.toISOString().slice(0, 10) : null,
          totalAmount: e.totalAmount.toString(),
          paidAmount: e.paidAmount.toString(),
          balanceDue: e.balanceDue.toString(),
          paymentStatus: e.paymentStatus,
          description: e.description,
          receiptUrl: e.receiptUrl,
          expenseAccount: e.expenseAccount,
          financialAccount: e.financialAccount,
          contact: e.contact,
        }))}
        expenseAccounts={expenseAccounts}
        wallets={wallets}
        contacts={contacts}
        taxRates={taxRates.map((t) => ({ ...t, rate: t.rate.toString() }))}
      />
    </Suspense>
  );
}
