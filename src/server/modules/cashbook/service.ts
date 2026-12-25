import type { Prisma } from "@prisma/client";
import { prisma } from "../../db";
import { writeAuditLog } from "../../lib/audit";
import type { BusinessContext } from "../../lib/auth";
import { parseDateOnly } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { dec, subMoney, toMoneyString } from "../../lib/money";
import { generateDocumentNumber } from "../../lib/numbering";
import type { CreateCashTxInput } from "@/shared/schemas/cashbook";
import type { FinancialAccountInput } from "@/shared/schemas/master";
import { postJournalEntry, voidJournalEntry } from "../accounting/engine";

export async function listFinancialAccountsWithBalances(businessId: string) {
  const [wallets, sums] = await Promise.all([
    prisma.financialAccount.findMany({
      where: { businessId, isActive: true },
      include: {
        account: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.journalLine.groupBy({
      by: ["accountId"],
      where: {
        businessId,
        journalEntry: { status: "POSTED" },
      },
      _sum: { debit: true, credit: true },
    }),
  ]);

  const balanceMap = new Map<string, string>();
  for (const row of sums) {
    balanceMap.set(
      row.accountId,
      toMoneyString(subMoney(row._sum.debit ?? 0, row._sum.credit ?? 0))
    );
  }

  return wallets.map((w) => ({
    ...w,
    currentBalance: balanceMap.get(w.accountId) ?? "0.00",
  }));
}

export async function createFinancialAccount(
  ctx: BusinessContext,
  input: FinancialAccountInput
) {
  const businessId = ctx.business.id;
  const openingDec = dec(input.openingBalance ?? 0);
  const today = new Date();
  const dateOnly = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );

  return prisma.$transaction(async (tx) => {
    // Cari kode akun 11xx berikutnya yang tersedia
    const existingCashAccounts = await tx.account.findMany({
      where: { businessId, code: { startsWith: "11" } },
      select: { code: true },
    });
    const maxNum = existingCashAccounts.reduce((acc, row) => {
      const n = Number.parseInt(row.code, 10);
      return Number.isFinite(n) && n > acc ? n : acc;
    }, 1100);
    const nextCode = String(maxNum + 1);

    const coaAccount = await tx.account.create({
      data: {
        businessId,
        code: nextCode,
        name: input.name,
        category: "ASSET",
        subCategory: "CASH_BANK",
        normalBalance: "DEBIT",
        isSystem: false,
        isActive: true,
      },
    });

    const wallet = await tx.financialAccount.create({
      data: {
        businessId,
        accountId: coaAccount.id,
        walletType: input.walletType,
        name: input.name,
        bankName: input.bankName || null,
        accountNumber: input.accountNumber || null,
        accountHolder: input.accountHolder || null,
        openingBalance: toMoneyString(openingDec),
        openingBalanceDate: openingDec.greaterThan(0) ? dateOnly : null,
        showOnInvoice: input.showOnInvoice,
        isActive: true,
      },
    });

    if (openingDec.greaterThan(0)) {
      const openingEquity = await tx.account.findFirst({
        where: { businessId, systemKey: "EQUITY_OPENING" },
      });
      if (!openingEquity) {
        throw new AppError(
          "MISSING_SYSTEM_ACCOUNT",
          "Akun Ekuitas Saldo Awal tidak ditemukan.",
          500
        );
      }

      await postJournalEntry(tx, {
        businessId,
        entryDate: dateOnly,
        referenceType: "OPENING_BALANCE",
        referenceId: wallet.id,
        memo: `Saldo awal ${wallet.name}`,
        createdBy: ctx.user.id,
        lines: [
          {
            accountId: coaAccount.id,
            debit: toMoneyString(openingDec),
            description: `Saldo awal ${wallet.name}`,
          },
          {
            accountId: openingEquity.id,
            credit: toMoneyString(openingDec),
            description: `Ekuitas saldo awal ${wallet.name}`,
          },
        ],
      });
    }

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "FINANCIAL_ACCOUNT_CREATED",
      entityType: "FinancialAccount",
      entityId: wallet.id,
      after: { name: wallet.name, walletType: wallet.walletType, openingBalance: toMoneyString(openingDec) },
    });

    return { ...wallet, account: coaAccount, currentBalance: toMoneyString(openingDec) };
  });
}

export async function createCashTransaction(
  ctx: BusinessContext,
  input: CreateCashTxInput
) {
  const businessId = ctx.business.id;
  const txDate = parseDateOnly(input.txDate);
  const amountStr = toMoneyString(input.amount);

  return prisma.$transaction(async (tx) => {
    let fromWallet = null;
    let toWallet = null;
    let counterpartAccount = null;

    if (input.fromFinancialAccountId) {
      fromWallet = await tx.financialAccount.findFirst({
        where: { id: input.fromFinancialAccountId, businessId, isActive: true },
      });
      if (!fromWallet) {
        throw new AppError("NOT_FOUND", "Rekening asal tidak ditemukan.", 404);
      }
    }

    if (input.toFinancialAccountId) {
      toWallet = await tx.financialAccount.findFirst({
        where: { id: input.toFinancialAccountId, businessId, isActive: true },
      });
      if (!toWallet) {
        throw new AppError("NOT_FOUND", "Rekening tujuan tidak ditemukan.", 404);
      }
    }

    if (input.txType !== "TRANSFER" && input.counterpartAccountId) {
      counterpartAccount = await tx.account.findFirst({
        where: { id: input.counterpartAccountId, businessId, isActive: true },
      });
      if (!counterpartAccount) {
        throw new AppError("NOT_FOUND", "Akun kategori tidak ditemukan.", 404);
      }
    }

    if (input.contactId) {
      const contact = await tx.contact.findFirst({
        where: { id: input.contactId, businessId },
        select: { id: true },
      });
      if (!contact) {
        throw new AppError("NOT_FOUND", "Kontak tidak ditemukan.", 404);
      }
    }

    if (input.costCenterId) {
      const cc = await tx.costCenter.findFirst({
        where: { id: input.costCenterId, businessId },
        select: { id: true },
      });
      if (!cc) {
        throw new AppError("NOT_FOUND", "Cost center / proyek tidak ditemukan.", 404);
      }
    }

    const txNo = await generateDocumentNumber(tx, businessId, "CASH_TX", txDate);

    let journalLines: Prisma.JournalLineCreateWithoutJournalEntryInput[] = [];
    let simpleLines: Array<{
      accountId: string;
      contactId?: string | null;
      debit?: string;
      credit?: string;
      description?: string;
    }> = [];

    if (input.txType === "CASH_IN") {
      simpleLines = [
        {
          accountId: toWallet!.accountId,
          contactId: input.contactId || null,
          debit: amountStr,
          description: input.description,
        },
        {
          accountId: counterpartAccount!.id,
          contactId: input.contactId || null,
          credit: amountStr,
          description: input.description,
        },
      ];
    } else if (input.txType === "CASH_OUT") {
      simpleLines = [
        {
          accountId: counterpartAccount!.id,
          contactId: input.contactId || null,
          debit: amountStr,
          description: input.description,
        },
        {
          accountId: fromWallet!.accountId,
          contactId: input.contactId || null,
          credit: amountStr,
          description: input.description,
        },
      ];
    } else {
      simpleLines = [
        {
          accountId: toWallet!.accountId,
          debit: amountStr,
          description: `Transfer dari ${fromWallet!.name}: ${input.description}`,
        },
        {
          accountId: fromWallet!.accountId,
          credit: amountStr,
          description: `Transfer ke ${toWallet!.name}: ${input.description}`,
        },
      ];
    }
    void journalLines;

    const journalEntry = await postJournalEntry(tx, {
      businessId,
      entryDate: txDate,
      referenceType: "CASH_TX",
      memo: `${txNo} — ${input.description}`,
      costCenterId: input.costCenterId || null,
      createdBy: ctx.user.id,
      lines: simpleLines,
    });

    const cashTx = await tx.cashTransaction.create({
      data: {
        businessId,
        txNo,
        txType: input.txType,
        txDate,
        fromFinancialAccountId: fromWallet?.id ?? null,
        toFinancialAccountId: toWallet?.id ?? null,
        counterpartAccountId: counterpartAccount?.id ?? null,
        contactId: input.contactId || null,
        costCenterId: input.costCenterId || null,
        amount: amountStr,
        description: input.description,
        receiptUrl: input.receiptUrl || null,
        status: "POSTED",
        journalEntryId: journalEntry.id,
        createdBy: ctx.user.id,
      },
      include: {
        fromFinancialAccount: { select: { id: true, name: true } },
        toFinancialAccount: { select: { id: true, name: true } },
        counterpartAccount: { select: { id: true, code: true, name: true } },
        contact: { select: { id: true, name: true } },
      },
    });

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "CASH_TX_CREATED",
      entityType: "CashTransaction",
      entityId: cashTx.id,
      after: { txNo, txType: input.txType, amount: amountStr },
    });

    return cashTx;
  });
}

export async function voidCashTransaction(
  ctx: BusinessContext,
  id: string,
  reason: string
) {
  const businessId = ctx.business.id;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.cashTransaction.findFirst({
      where: { id, businessId },
    });
    if (!existing) {
      throw new AppError("NOT_FOUND", "Transaksi kas tidak ditemukan.", 404);
    }
    if (existing.status === "VOID") {
      throw new AppError("ALREADY_VOID", "Transaksi ini sudah di-VOID.", 409);
    }

    if (existing.journalEntryId) {
      await voidJournalEntry(tx, {
        businessId,
        journalEntryId: existing.journalEntryId,
        userId: ctx.user.id,
        reason,
      });
    }

    const updated = await tx.cashTransaction.update({
      where: { id: existing.id },
      data: { status: "VOID" },
    });

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "CASH_TX_VOIDED",
      entityType: "CashTransaction",
      entityId: existing.id,
      before: { status: existing.status },
      after: { status: "VOID", reason },
    });

    return updated;
  });
}
