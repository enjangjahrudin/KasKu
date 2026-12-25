import { prisma } from "../../db";
import { writeAuditLog } from "../../lib/audit";
import type { BusinessContext } from "../../lib/auth";
import { parseDateOnly } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { addMoney, dec, subMoney, toMoneyString } from "../../lib/money";
import { generateDocumentNumber } from "../../lib/numbering";
import type { CreatePaymentInput } from "@/shared/schemas/invoices";
import { postJournalEntry, voidJournalEntry } from "../accounting/engine";

export function buildPaymentJournalLines(params: {
  direction: "IN" | "OUT";
  walletAccountId: string;
  arOrApAccountId: string;
  withholdingAccountId?: string | null;
  cashAmount: string;
  withholdingAmount: string;
  contactId?: string | null;
  paymentNo: string;
}) {
  const cashDec = dec(params.cashAmount);
  const whtDec = dec(params.withholdingAmount);
  const grossDec = addMoney(cashDec, whtDec);
  const lines: Array<{
    accountId: string;
    contactId?: string | null;
    debit?: string;
    credit?: string;
    description?: string;
  }> = [];

  if (params.direction === "IN") {
    lines.push({
      accountId: params.walletAccountId,
      contactId: params.contactId ?? null,
      debit: toMoneyString(cashDec),
      description: `Penerimaan ${params.paymentNo}`,
    });
    if (whtDec.greaterThan(0) && params.withholdingAccountId) {
      lines.push({
        accountId: params.withholdingAccountId,
        contactId: params.contactId ?? null,
        debit: toMoneyString(whtDec),
        description: `Potongan PPh ${params.paymentNo}`,
      });
    }
    lines.push({
      accountId: params.arOrApAccountId,
      contactId: params.contactId ?? null,
      credit: toMoneyString(grossDec),
      description: `Pelunasan piutang ${params.paymentNo}`,
    });
  } else {
    lines.push({
      accountId: params.arOrApAccountId,
      contactId: params.contactId ?? null,
      debit: toMoneyString(grossDec),
      description: `Pelunasan utang ${params.paymentNo}`,
    });
    lines.push({
      accountId: params.walletAccountId,
      contactId: params.contactId ?? null,
      credit: toMoneyString(cashDec),
      description: `Pembayaran keluar ${params.paymentNo}`,
    });
    if (whtDec.greaterThan(0) && params.withholdingAccountId) {
      lines.push({
        accountId: params.withholdingAccountId,
        contactId: params.contactId ?? null,
        credit: toMoneyString(whtDec),
        description: `Potongan PPh ${params.paymentNo}`,
      });
    }
  }

  return lines;
}

export async function recordPayment(
  ctx: BusinessContext,
  input: CreatePaymentInput
) {
  const businessId = ctx.business.id;
  const paymentDate = parseDateOnly(input.paymentDate);
  const cashDec = dec(input.amount);
  const whtDec = dec(input.withholdingTaxAmount ?? 0);
  const grossDec = addMoney(cashDec, whtDec);

  const allocTotal = input.allocations.reduce(
    (acc, a) => addMoney(acc, a.allocatedAmount),
    dec(0)
  );
  if (!allocTotal.equals(grossDec)) {
    throw new AppError(
      "ALLOCATION_MISMATCH",
      `Total alokasi (${toMoneyString(allocTotal)}) harus sama dengan jumlah bayar + potongan pajak (${toMoneyString(grossDec)}).`,
      400
    );
  }

  return prisma.$transaction(async (tx) => {
    // Cek idempotency agar retry tidak mencatat pembayaran ganda
    if (input.idempotencyKey) {
      const existingIdem = await tx.payment.findFirst({
        where: { businessId, idempotencyKey: input.idempotencyKey },
        include: { allocations: true },
      });
      if (existingIdem) return existingIdem;
    }

    const wallet = await tx.financialAccount.findFirst({
      where: { id: input.financialAccountId, businessId, isActive: true },
    });
    if (!wallet) {
      throw new AppError("NOT_FOUND", "Rekening kas/bank tidak ditemukan.", 404);
    }

    const sysKey = input.direction === "IN" ? "AR_DEFAULT" : "AP_DEFAULT";
    const arOrApAccount = await tx.account.findFirst({
      where: { businessId, systemKey: sysKey },
    });
    if (!arOrApAccount) {
      throw new AppError(
        "MISSING_SYSTEM_ACCOUNT",
        `Akun sistem ${sysKey} tidak ditemukan.`,
        500
      );
    }

    let withholdingAccountId: string | null = null;
    if (whtDec.greaterThan(0)) {
      if (input.withholdingAccountId) {
        const whtAcc = await tx.account.findFirst({
          where: { id: input.withholdingAccountId, businessId },
        });
        if (!whtAcc) {
          throw new AppError("NOT_FOUND", "Akun potongan pajak tidak ditemukan.", 404);
        }
        withholdingAccountId = whtAcc.id;
      } else {
        const defaultWhtKey =
          input.direction === "IN" ? "PPH23_PREPAID" : "PPH_PAYABLE";
        const defaultWht = await tx.account.findFirst({
          where: { businessId, systemKey: defaultWhtKey },
        });
        if (!defaultWht) {
          throw new AppError(
            "MISSING_SYSTEM_ACCOUNT",
            `Akun default potongan pajak (${defaultWhtKey}) tidak ditemukan.`,
            500
          );
        }
        withholdingAccountId = defaultWht.id;
      }
    }

    let resolvedContactId: string | null = input.contactId || null;

    // Validasi & perbarui setiap alokasi invoice atau expense
    for (const alloc of input.allocations) {
      const allocDec = dec(alloc.allocatedAmount);

      if (input.direction === "IN") {
        if (!alloc.invoiceId) {
          throw new AppError(
            "INVALID_ALLOCATION",
            "invoiceId wajib diisi untuk pembayaran masuk.",
            400
          );
        }
        const invoice = await tx.invoice.findFirst({
          where: { id: alloc.invoiceId, businessId, docType: "INVOICE" },
        });
        if (!invoice) {
          throw new AppError("NOT_FOUND", "Invoice tidak ditemukan.", 404);
        }
        if (invoice.status !== "SENT" && invoice.status !== "PARTIAL") {
          throw new AppError(
            "INVALID_STATUS",
            `Invoice ${invoice.invoiceNo} tidak dalam status menerima pembayaran.`,
            409
          );
        }
        const balanceDec = dec(invoice.balanceDue.toString());
        if (allocDec.greaterThan(balanceDec)) {
          throw new AppError(
            "OVERPAYMENT",
            `Alokasi (${toMoneyString(allocDec)}) melebihi sisa tagihan ${invoice.invoiceNo} (${toMoneyString(balanceDec)}).`,
            400
          );
        }

        const newPaid = addMoney(invoice.paidAmount.toString(), allocDec);
        const newBalance = subMoney(invoice.totalAmount.toString(), newPaid);
        const newStatus = newBalance.isZero() ? "PAID" : "PARTIAL";

        await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            paidAmount: toMoneyString(newPaid),
            balanceDue: toMoneyString(newBalance),
            status: newStatus,
            paidAt: newStatus === "PAID" ? paymentDate : null,
          },
        });

        if (!resolvedContactId) resolvedContactId = invoice.contactId;
      } else {
        if (!alloc.expenseId) {
          throw new AppError(
            "INVALID_ALLOCATION",
            "expenseId wajib diisi untuk pembayaran keluar.",
            400
          );
        }
        const expense = await tx.expense.findFirst({
          where: { id: alloc.expenseId, businessId },
        });
        if (!expense) {
          throw new AppError("NOT_FOUND", "Tagihan biaya tidak ditemukan.", 404);
        }
        if (
          expense.paymentStatus !== "UNPAID" &&
          expense.paymentStatus !== "PARTIAL"
        ) {
          throw new AppError(
            "INVALID_STATUS",
            `Biaya ${expense.expenseNo} tidak dalam status menerima pelunasan.`,
            409
          );
        }
        const balanceDec = dec(expense.balanceDue.toString());
        if (allocDec.greaterThan(balanceDec)) {
          throw new AppError(
            "OVERPAYMENT",
            `Alokasi (${toMoneyString(allocDec)}) melebihi sisa utang ${expense.expenseNo} (${toMoneyString(balanceDec)}).`,
            400
          );
        }

        const newPaid = addMoney(expense.paidAmount.toString(), allocDec);
        const newBalance = subMoney(expense.totalAmount.toString(), newPaid);
        const newStatus = newBalance.isZero() ? "PAID" : "PARTIAL";

        await tx.expense.update({
          where: { id: expense.id },
          data: {
            paidAmount: toMoneyString(newPaid),
            balanceDue: toMoneyString(newBalance),
            paymentStatus: newStatus,
          },
        });

        if (!resolvedContactId && expense.contactId) {
          resolvedContactId = expense.contactId;
        }
      }
    }

    const paymentNo = await generateDocumentNumber(
      tx,
      businessId,
      "PAYMENT",
      paymentDate
    );

    const lines = buildPaymentJournalLines({
      direction: input.direction,
      walletAccountId: wallet.accountId,
      arOrApAccountId: arOrApAccount.id,
      withholdingAccountId,
      cashAmount: toMoneyString(cashDec),
      withholdingAmount: toMoneyString(whtDec),
      contactId: resolvedContactId,
      paymentNo,
    });

    const journalEntry = await postJournalEntry(tx, {
      businessId,
      entryDate: paymentDate,
      referenceType: "PAYMENT",
      memo: `${paymentNo} (${input.direction === "IN" ? "Penerimaan" : "Pembayaran Utang"})`,
      createdBy: ctx.user.id,
      lines,
    });

    const payment = await tx.payment.create({
      data: {
        businessId,
        paymentNo,
        direction: input.direction,
        contactId: resolvedContactId,
        financialAccountId: wallet.id,
        paymentDate,
        amount: toMoneyString(cashDec),
        withholdingTaxAmount: toMoneyString(whtDec),
        withholdingAccountId,
        method: input.method,
        referenceNo: input.referenceNo || null,
        proofUrl: input.proofUrl || null,
        notes: input.notes || null,
        status: "POSTED",
        idempotencyKey: input.idempotencyKey || null,
        journalEntryId: journalEntry.id,
        createdBy: ctx.user.id,
        allocations: {
          create: input.allocations.map((a) => ({
            invoiceId: input.direction === "IN" ? a.invoiceId! : null,
            expenseId: input.direction === "OUT" ? a.expenseId! : null,
            allocatedAmount: toMoneyString(a.allocatedAmount),
          })),
        },
      },
      include: {
        financialAccount: { select: { id: true, name: true } },
        contact: { select: { id: true, name: true } },
        allocations: true,
      },
    });

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "PAYMENT_CREATED",
      entityType: "Payment",
      entityId: payment.id,
      after: {
        paymentNo,
        direction: input.direction,
        amount: toMoneyString(cashDec),
        withholdingTaxAmount: toMoneyString(whtDec),
      },
    });

    return payment;
  });
}

export async function voidPayment(
  ctx: BusinessContext,
  paymentId: string,
  reason: string
) {
  const businessId = ctx.business.id;

  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findFirst({
      where: { id: paymentId, businessId },
      include: { allocations: true },
    });

    if (!payment) {
      throw new AppError("NOT_FOUND", "Pembayaran tidak ditemukan.", 404);
    }
    if (payment.status === "VOID") {
      throw new AppError("ALREADY_VOID", "Pembayaran ini sudah dibatalkan.", 409);
    }

    if (payment.journalEntryId) {
      await voidJournalEntry(tx, {
        businessId,
        journalEntryId: payment.journalEntryId,
        userId: ctx.user.id,
        reason,
      });
    }

    // Kembalikan paidAmount & balanceDue pada invoice/expense terkait
    for (const alloc of payment.allocations) {
      const allocDec = dec(alloc.allocatedAmount.toString());

      if (alloc.invoiceId) {
        const inv = await tx.invoice.findFirst({
          where: { id: alloc.invoiceId, businessId },
        });
        if (inv) {
          const newPaid = subMoney(inv.paidAmount.toString(), allocDec);
          const safePaid = newPaid.isNegative() ? dec(0) : newPaid;
          const newBalance = subMoney(inv.totalAmount.toString(), safePaid);
          await tx.invoice.update({
            where: { id: inv.id },
            data: {
              paidAmount: toMoneyString(safePaid),
              balanceDue: toMoneyString(newBalance),
              status: safePaid.isZero() ? "SENT" : "PARTIAL",
              paidAt: null,
            },
          });
        }
      }

      if (alloc.expenseId) {
        const exp = await tx.expense.findFirst({
          where: { id: alloc.expenseId, businessId },
        });
        if (exp) {
          const newPaid = subMoney(exp.paidAmount.toString(), allocDec);
          const safePaid = newPaid.isNegative() ? dec(0) : newPaid;
          const newBalance = subMoney(exp.totalAmount.toString(), safePaid);
          await tx.expense.update({
            where: { id: exp.id },
            data: {
              paidAmount: toMoneyString(safePaid),
              balanceDue: toMoneyString(newBalance),
              paymentStatus: safePaid.isZero() ? "UNPAID" : "PARTIAL",
            },
          });
        }
      }
    }

    const updated = await tx.payment.update({
      where: { id: payment.id },
      data: { status: "VOID" },
    });

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "PAYMENT_VOIDED",
      entityType: "Payment",
      entityId: payment.id,
      before: { status: payment.status },
      after: { status: "VOID", reason },
    });

    return updated;
  });
}
