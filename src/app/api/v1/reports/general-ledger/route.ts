import { NextResponse } from "next/server";
import { requireBusinessContext } from "@/server/lib/auth";
import { getMonthRange } from "@/server/lib/dates";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { toCsvBuffer } from "@/server/modules/reports/csv";
import { getGeneralLedger } from "@/server/modules/reports/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "reports:financial");
    const url = new URL(req.url);
    const accountId = url.searchParams.get("accountId")?.trim();
    if (!accountId) {
      throw new AppError("VALIDATION_ERROR", "Parameter accountId wajib diisi.", 400);
    }
    const defaultRange = getMonthRange();
    const from = url.searchParams.get("from") || defaultRange.from;
    const to = url.searchParams.get("to") || defaultRange.to;
    const format = (url.searchParams.get("format") || "json").toLowerCase();

    const report = await getGeneralLedger(ctx.business.id, { accountId, from, to });
    if (!report) {
      throw new AppError("NOT_FOUND", "Akun tidak ditemukan.", 404);
    }

    if (format === "csv") {
      const rows: unknown[][] = [
        [from, "-", "OPENING", "Saldo Awal", "0.00", "0.00", report.openingBalance],
        ...report.entries.map((e) => [
          e.entryDate,
          e.entryNo,
          e.referenceType,
          e.description,
          e.debit,
          e.credit,
          e.balance,
        ]),
      ];
      const csv = toCsvBuffer(
        ["Tanggal", "No. Jurnal", "Referensi", "Keterangan", "Debit", "Kredit", "Saldo"],
        rows
      );
      return new NextResponse(new Uint8Array(csv), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="buku-besar-${report.account.code}-${from}.csv"`,
        },
      });
    }

    return okResponse(report);
  } catch (error) {
    return handleApiError(error);
  }
}
