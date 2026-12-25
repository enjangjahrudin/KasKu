import type { DbClient } from "../../db";
import { writeAuditLog } from "../../lib/audit";
import { AppError } from "../../lib/errors";
import {
  type JournalLineInput,
  toMoneyString,
  validateJournalBalance,
} from "../../lib/money";
import { generateDocumentNumber } from "../../lib/numbering";

export type JournalReferenceType =
  | "INVOICE"
  | "PAYMENT"
  | "CASH_TX"
  | "EXPENSE"
  | "OPENING_BALANCE"
  | "MANUAL"
  | "REVERSAL";

export interface PostJournalEntryInput {
  businessId: string;
  entryDate: Date;
  referenceType: JournalReferenceType;
  referenceId?: string | null;
  memo?: string | null;
  costCenterId?: string | null;
  createdBy?: string | null;
  reversedEntryId?: string | null;
  lines: JournalLineInput[];
}

function toDateOnlyKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Memastikan tanggal transaksi tidak berada pada periode yang sudah ditutup buku (lock_date).
 */
export async function assertPeriodNotLocked(
  tx: DbClient,
  businessId: string,
  entryDate: Date
): Promise<void> {
  const business = await tx.business.findUnique({
    where: { id: businessId },
    select: { lockDate: true },
  });

  if (!business) {
    throw new AppError("NOT_FOUND", "Bisnis tidak ditemukan.", 404);
  }

  if (business.lockDate) {
    const entryKey = toDateOnlyKey(entryDate);
    const lockKey = toDateOnlyKey(business.lockDate);
    if (entryKey <= lockKey) {
      throw new AppError(
        "PERIOD_LOCKED",
        `Periode akuntansi sampai tanggal ${lockKey} telah dikunci (tutup buku).`,
        422,
        { entryDate: entryKey, lockDate: lockKey }
      );
    }
  }
}

/**
 * Memposting jurnal double-entry secara atomik dengan validasi keseimbangan debit == kredit.
 * WAJIB dipanggil di dalam transaksi Prisma.
 */
export async function postJournalEntry(
  tx: DbClient,
  input: PostJournalEntryInput
) {
  await assertPeriodNotLocked(tx, input.businessId, input.entryDate);

  const validated = validateJournalBalance(input.lines);
  const entryNo = await generateDocumentNumber(
    tx,
    input.businessId,
    "JOURNAL",
    input.entryDate
  );

  const entry = await tx.journalEntry.create({
    data: {
      businessId: input.businessId,
      entryNo,
      entryDate: input.entryDate,
      referenceType: input.referenceType,
      referenceId: input.referenceId ?? null,
      memo: input.memo ?? null,
      status: "POSTED",
      reversedEntryId: input.reversedEntryId ?? null,
      costCenterId: input.costCenterId ?? null,
      totalDebit: toMoneyString(validated.totalDebit),
      totalCredit: toMoneyString(validated.totalCredit),
      createdBy: input.createdBy ?? null,
      postedAt: new Date(),
      lines: {
        create: validated.lines.map((line) => ({
          businessId: input.businessId,
          accountId: line.accountId,
          contactId: line.contactId,
          debit: toMoneyString(line.debit),
          credit: toMoneyString(line.credit),
          description: line.description,
        })),
      },
    },
    include: {
      lines: true,
    },
  });

  return entry;
}

export interface VoidJournalEntryInput {
  businessId: string;
  journalEntryId: string;
  userId?: string | null;
  reason: string;
  reversalDate?: Date;
}

/**
 * Membatalkan jurnal terposting dengan cara menandai VOID dan membuat jurnal pembalik
 * (swap debit <-> kredit) sehingga riwayat audit akuntansi tetap imutabel.
 */
export async function voidJournalEntry(
  tx: DbClient,
  input: VoidJournalEntryInput
) {
  const original = await tx.journalEntry.findFirst({
    where: {
      id: input.journalEntryId,
      businessId: input.businessId,
    },
    include: {
      lines: true,
    },
  });

  if (!original) {
    throw new AppError("NOT_FOUND", "Jurnal tidak ditemukan.", 404);
  }

  if (original.status === "VOID") {
    throw new AppError(
      "ALREADY_VOID",
      "Jurnal ini sudah dibatalkan (VOID) sebelumnya.",
      409
    );
  }

  const effectiveDate = input.reversalDate ?? original.entryDate;
  await assertPeriodNotLocked(tx, input.businessId, original.entryDate);
  await assertPeriodNotLocked(tx, input.businessId, effectiveDate);

  // Tandai jurnal asli sebagai VOID
  const voidedOriginal = await tx.journalEntry.update({
    where: { id: original.id },
    data: { status: "VOID" },
  });

  // Buat jurnal pembalik dengan debit & kredit bertukar posisi
  const reversalLines: JournalLineInput[] = original.lines.map((line) => ({
    accountId: line.accountId,
    contactId: line.contactId,
    debit: line.credit.toString(),
    credit: line.debit.toString(),
    description: `Pembalik: ${line.description ?? original.entryNo}`,
  }));

  const reversalEntry = await postJournalEntry(tx, {
    businessId: input.businessId,
    entryDate: effectiveDate,
    referenceType: "REVERSAL",
    referenceId: original.id,
    memo: `VOID ${original.entryNo} — ${input.reason}`,
    costCenterId: original.costCenterId,
    createdBy: input.userId ?? null,
    reversedEntryId: original.id,
    lines: reversalLines,
  });

  await writeAuditLog(tx, {
    businessId: input.businessId,
    userId: input.userId ?? null,
    action: "JOURNAL_VOIDED",
    entityType: "JournalEntry",
    entityId: original.id,
    before: { status: original.status, entryNo: original.entryNo },
    after: {
      status: "VOID",
      reversalEntryId: reversalEntry.id,
      reversalEntryNo: reversalEntry.entryNo,
      reason: input.reason,
    },
  });

  return { voidedOriginal, reversalEntry };
}
