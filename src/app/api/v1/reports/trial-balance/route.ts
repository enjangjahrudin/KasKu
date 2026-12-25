import { NextResponse } from "next/server";
import { requireBusinessContext } from "@/server/lib/auth";
import { getMonthRange } from "@/server/lib/dates";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { formatIDR } from "@/server/lib/money";
import { generateReportPdf } from "@/server/modules/pdf/generator";
import { toCsvBuffer } from "@/server/modules/reports/csv";
import { getTrialBalance } from "@/server/modules/reports/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "reports:financial");
    const url = new URL(req.url);
    const defaultRange = getMonthRange();
    const from = url.searchParams.get("from") || defaultRange.from;
    const to = url.searchParams.get("to") || defaultRange.to;
    const format = (url.searchParams.get("format") || "json").toLowerCase();

    const report = await getTrialBalance(ctx.business.id, { from, to });

    if (format === "csv") {
      const rows: unknown[][] = report.rows.map((r) => [
        r.code,
        r.name,
        r.openingDebit,
        r.openingCredit,
        r.periodDebit,
        r.periodCredit,
        r.endingDebit,
        r.endingCredit,
      ]);
      const csv = toCsvBuffer(
        [
          "Kode",
          "Nama Akun",
          "Awal Debit",
          "Awal Kredit",
          "Mutasi Debit",
          "Mutasi Kredit",
          "Akhir Debit",
          "Akhir Kredit",
        ],
        rows
      );
      return new NextResponse(new Uint8Array(csv), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="neraca-saldo-${from}-sd-${to}.csv"`,
        },
      });
    }

    if (format === "pdf") {
      const pdfBytes = await generateReportPdf({
        title: "NERACA SALDO (TRIAL BALANCE)",
        businessName: ctx.business.name,
        subtitle: `Periode ${from} s.d. ${to}`,
        brandColor: ctx.business.brandColor,
        columns: ["Kode", "Akun", "Mutasi Debit", "Mutasi Kredit", "Akhir Debit", "Akhir Kredit"],
        rows: report.rows.map((r) => [
          r.code,
          r.name,
          formatIDR(r.periodDebit),
          formatIDR(r.periodCredit),
          formatIDR(r.endingDebit),
          formatIDR(r.endingCredit),
        ]),
        summaryRows: [
          ["Total Mutasi Debit", formatIDR(report.totals.periodDebit)],
          ["Total Mutasi Kredit", formatIDR(report.totals.periodCredit)],
          ["Total Akhir Debit", formatIDR(report.totals.endingDebit)],
          ["Total Akhir Kredit", formatIDR(report.totals.endingCredit)],
        ],
      });
      return new NextResponse(Buffer.from(pdfBytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="neraca-saldo-${from}-sd-${to}.pdf"`,
        },
      });
    }

    return okResponse(report);
  } catch (error) {
    return handleApiError(error);
  }
}
