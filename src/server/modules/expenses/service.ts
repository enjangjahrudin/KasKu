import { prisma } from "../../db";
import { writeAuditLog } from "../../lib/audit";
import type { BusinessContext } from "../../lib/auth";
import { parseDateOnly } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { addMoney, dec, pctOf, toMoneyString } from "../../lib/money";
import { generateDocumentNumber } from "../../lib/numbering";
import type { CreateExpenseInput } from "@/shared/schemas/expenses";
import { postJournalEntry, voidJournalEntry } from "../accounting/engine";

export async function createExpense(
  ctx: BusinessContext,
  input: CreateExpenseInput
) {
  const businessId = ctx.business.id;
  const expenseDate = parseDateOnly(input.expenseDate);
  const dueDate = input.dueDate ? parseDateOnly(input.dueDate) : null;
  const amountDec = dec(input.amount);

  return prisma.$transaction(async (tx) => {
    const expenseAccount = await tx.account.findFirst({
      where: { id: input.expenseAccountId, businessId, isActive: true },
    });
    if (!expenseAccount) {
      throw new AppError("NOT_FOUND", "Kategori beban tidak ditemukan.", 404);
    }

    let wallet = null;
    if (input.paymentStatus === "PAID") {
      wallet = await tx.financialAccount.findFirst({
        where: { id: input.financialAccountId!, businessId, isActive: true },
      });
      if (!wallet) {
        throw new AppError("NOT_FOUND", "Rekening kas/bank tidak ditemukan.", 404);
      }
    }

    if (input.contactId) {
      const contact = await tx.contact.findFirst({
        where: { id: input.contactId, businessId },
        select: { id: true },
      });
      if (!contact) {
        throw new AppError("NOT_FOUND", "Supplier/kontak tidak ditemukan.", 404);
      }
    }

    let taxRate = null;
    let taxAmountDec = dec(0);
    if (input.taxRateId) {
      taxRate = await tx.taxRate.findFirst({
        where: { id: input.taxRateId, businessId, isActive: true },
      });
      if (!taxRate) {
        throw new AppError("NOT_FOUND", "Tarif pajak tidak ditemukan.", 404);
      }
      if (taxRate.taxType === "ADDITIVE") {
        taxAmountDec = pctOf(amountDec, taxRate.rate.toString());
      }
    }

    const totalAmountDec = addMoney(amountDec, taxAmountDec);
    const amountStr = toMoneyString(amountDec);
    const taxStr = toMoneyString(taxAmountDec);
    const totalStr = toMoneyString(totalAmountDec);

    let creditAccountId: string;
    if (input.paymentStatus === "PAID") {
      creditAccountId = wallet!.accountId;
    } else {
      const apAccount = await tx.account.findFirst({
        where: { businessId, systemKey: "AP_DEFAULT" },
      });
      if (!apAccount) {
        throw new AppError(
          "MISSING_SYSTEM_ACCOUNT",
          "Akun Utang Usaha (AP_DEFAULT) tidak ditemukan.",
          500
        );
      }
      creditAccountId = apAccount.id;
    }

    const lines: Array<{
      accountId: string;
      contactId?: string | null;
      debit?: string;
      credit?: string;
      description?: string;
    }> = [
      {
        accountId: expenseAccount.id,
        contactId: input.contactId || null,
        debit: amountStr,
        description: input.description,
      },
    ];

    if (taxRate && taxAmountDec.greaterThan(0)) {
      lines.push({
        accountId: taxRate.purchaseAccountId,
        contactId: input.contactId || null,
        debit: taxStr,
        description: `${taxRate.name} — ${input.description}`,
      });
    }

    lines.push({
      accountId: creditAccountId,
      contactId: input.contactId || null,
      credit: totalStr,
      description: input.description,
    });

    const expenseNo = await generateDocumentNumber(
      tx,
      businessId,
      "EXPENSE",
      expenseDate
    );

    const journalEntry = await postJournalEntry(tx, {
      businessId,
      entryDate: expenseDate,
      referenceType: "EXPENSE",
      memo: `${expenseNo} — ${input.description}`,
      costCenterId: input.costCenterId || null,
      createdBy: ctx.user.id,
      lines,
    });

    const isPaid = input.paymentStatus === "PAID";
    const expense = await tx.expense.create({
      data: {
        businessId,
        expenseNo,
        expenseDate,
        dueDate,
        contactId: input.contactId || null,
        expenseAccountId: expenseAccount.id,
        financialAccountId: wallet?.id ?? null,
        costCenterId: input.costCenterId || null,
        taxRateId: taxRate?.id ?? null,
        amount: amountStr,
        taxAmount: taxStr,
        totalAmount: totalStr,
        paidAmount: isPaid ? totalStr : "0.00",
        balanceDue: isPaid ? "0.00" : totalStr,
        paymentStatus: input.paymentStatus,
        description: input.description,
        receiptUrl: input.receiptUrl || null,
        journalEntryId: journalEntry.id,
        createdBy: ctx.user.id,
      },
      include: {
        expenseAccount: { select: { id: true, code: true, name: true } },
        financialAccount: { select: { id: true, name: true } },
        contact: { select: { id: true, name: true } },
        taxRate: { select: { id: true, name: true, rate: true } },
      },
    });

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "EXPENSE_CREATED",
      entityType: "Expense",
      entityId: expense.id,
      after: { expenseNo, totalAmount: totalStr, paymentStatus: input.paymentStatus },
    });

    return expense;
  });
}

export async function voidExpense(
  ctx: BusinessContext,
  id: string,
  reason: string
) {
  const businessId = ctx.business.id;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.expense.findFirst({
      where: { id, businessId },
      include: {
        paymentAllocations: {
          include: { payment: { select: { status: true } } },
        },
      },
    });

    if (!existing) {
      throw new AppError("NOT_FOUND", "Data biaya tidak ditemukan.", 404);
    }
    if (existing.paymentStatus === "VOID") {
      throw new AppError("ALREADY_VOID", "Biaya ini sudah di-VOID.", 409);
    }

    const hasActivePayments = existing.paymentAllocations.some(
      (a) => a.payment.status === "POSTED"
    );
    if (hasActivePayments) {
      throw new AppError(
        "HAS_ACTIVE_PAYMENTS",
        "Batalkan (void) pembayaran utang terkait terlebih dahulu sebelum membatalkan biaya ini.",
        409
      );
    }

    if (existing.journalEntryId) {
      await voidJournalEntry(tx, {
        businessId,
        journalEntryId: existing.journalEntryId,
        userId: ctx.user.id,
        reason,
      });
    }

    const updated = await tx.expense.update({
      where: { id: existing.id },
      data: { paymentStatus: "VOID" },
    });

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "EXPENSE_VOIDED",
      entityType: "Expense",
      entityId: existing.id,
      before: { paymentStatus: existing.paymentStatus },
      after: { paymentStatus: "VOID", reason },
    });

    return updated;
  });
}
