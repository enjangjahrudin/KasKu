import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { voidJournalEntry } from "@/server/modules/accounting/engine";
import { voidReasonSchema } from "@/shared/schemas/master";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "period:lock");
    const body = await req.json();
    const { reason } = voidReasonSchema.parse(body);

    const result = await prisma.$transaction(async (tx) => {
      const entry = await tx.journalEntry.findFirst({
        where: { id, businessId: ctx.business.id },
      });
      if (!entry) {
        throw new AppError("NOT_FOUND", "Jurnal tidak ditemukan.", 404);
      }
      if (entry.referenceType !== "MANUAL") {
        throw new AppError(
          "AUTO_JOURNAL_LOCKED",
          "Jurnal otomatis hanya dapat dibatalkan melalui tombol Void pada dokumen sumbernya (Invoice / Pembayaran / Kas / Biaya).",
          409
        );
      }

      return voidJournalEntry(tx, {
        businessId: ctx.business.id,
        journalEntryId: entry.id,
        userId: ctx.user.id,
        reason,
      });
    });

    return okResponse(result);
  } catch (error) {
    return handleApiError(error);
  }
}
