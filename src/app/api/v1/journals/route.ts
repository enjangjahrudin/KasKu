import { prisma } from "@/server/db";
import { writeAuditLog } from "@/server/lib/audit";
import { requireBusinessContext } from "@/server/lib/auth";
import { parseDateOnly } from "@/server/lib/dates";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { postJournalEntry } from "@/server/modules/accounting/engine";
import { createManualJournalSchema } from "@/shared/schemas/phase2";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "reports:financial");
    const url = new URL(req.url);
    const refType = url.searchParams.get("referenceType")?.trim();

    const entries = await prisma.journalEntry.findMany({
      where: {
        businessId: ctx.business.id,
        ...(refType && refType !== "ALL" ? { referenceType: refType } : {}),
      },
      include: {
        lines: {
          include: {
            account: { select: { id: true, code: true, name: true } },
          },
        },
        creator: { select: { fullName: true } },
      },
      orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
      take: 150,
    });

    return okResponse(entries);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "period:lock");
    const body = await req.json();
    const input = createManualJournalSchema.parse(body);

    const created = await prisma.$transaction(async (tx) => {
      const accountIds = [...new Set(input.lines.map((l) => l.accountId))];
      const foundAccounts = await tx.account.findMany({
        where: { id: { in: accountIds }, businessId: ctx.business.id, isActive: true },
        select: { id: true },
      });
      if (foundAccounts.length !== accountIds.length) {
        throw new AppError("NOT_FOUND", "Satu atau lebih akun CoA tidak ditemukan.", 404);
      }

      if (input.costCenterId) {
        const cc = await tx.costCenter.findFirst({
          where: { id: input.costCenterId, businessId: ctx.business.id },
          select: { id: true },
        });
        if (!cc) {
          throw new AppError("NOT_FOUND", "Proyek / Cost center tidak ditemukan.", 404);
        }
      }

      const entry = await postJournalEntry(tx, {
        businessId: ctx.business.id,
        entryDate: parseDateOnly(input.entryDate),
        referenceType: "MANUAL",
        memo: input.memo,
        costCenterId: input.costCenterId || null,
        createdBy: ctx.user.id,
        lines: input.lines.map((l) => ({
          accountId: l.accountId,
          debit: l.debit,
          credit: l.credit,
          description: l.description || input.memo,
        })),
      });

      await writeAuditLog(tx, {
        businessId: ctx.business.id,
        userId: ctx.user.id,
        action: "MANUAL_JOURNAL_POSTED",
        entityType: "JournalEntry",
        entityId: entry.id,
        after: { entryNo: entry.entryNo, memo: entry.memo, totalDebit: entry.totalDebit.toString() },
      });

      return entry;
    });

    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
