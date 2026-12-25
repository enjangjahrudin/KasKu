import { NextResponse } from "next/server";
import { requireBusinessContext } from "@/server/lib/auth";
import { getMonthRange } from "@/server/lib/dates";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { formatIDR } from "@/server/lib/money";
import { generateReportPdf } from "@/server/modules/pdf/generator";
import { toCsvBuffer } from "@/server/modules/reports/csv";
import { getProfitAndLoss } from "@/server/modules/reports/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "reports:financial");
    const url = new URL(req.url);
    const defaultRange = getMonthRange();
    const from = url.searchParams.get("from") || defaultRange.from;
    const to = url.searchParams.get("to") || defaultRange.to;
    const costCenterId = url.searchParams.get("costCenterId") || undefined;
    const format = (url.searchParams.get("format") || "json").toLowerCase();

    const report = await getProfitAndLoss(ctx.business.id, {
      from,
      to,
      costCenterId,
    });

    if (format === "csv") {
      const rows: unknown[][] = [
        ...report.revenue.map((r) => ["PENDAPATAN", r.code, r.name, r.amount]),
        ...report.cogs.map((r) => ["HPP / BIAYA POKOK", r.code, r.name, r.amount]),
        ...report.expenses.map((r) => ["BEBAN OPERASIONAL", r.code, r.name, r.amount]),
        ["RINGKASAN", "", "Total Pendapatan", report.summary.totalRevenue],
        ["RINGKASAN", "", "Total HPP", report.summary.totalCogs],
        ["RINGKASAN", "", "Laba Kotor", report.summary.grossProfit],
        ["RINGKASAN", "", "Total Beban Operasional", report.summary.totalExpenses],
        ["RINGKASAN", "", "LABA BERSIH", report.summary.netProfit],
      ];
      const csv = toCsvBuffer(["Kelompok", "Kode Akun", "Nama Akun", "Jumlah (IDR)"], rows);
      return new NextResponse(new Uint8Array(csv), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="laba-rugi-${from}-sd-${to}.csv"`,
        },
      });
    }

    if (format === "pdf") {
      const pdfBytes = await generateReportPdf({
        title: "LAPORAN LABA RUGI",
        businessName: ctx.business.name,
        subtitle: `Periode ${from} s.d. ${to}`,
        brandColor: ctx.business.brandColor,
        columns: ["Kelompok", "Kode", "Akun", "Jumlah"],
        rows: [
          ...report.revenue.map((r) => ["Pendapatan", r.code, r.name, formatIDR(r.amount)]),
          ...report.cogs.map((r) => ["HPP", r.code, r.name, formatIDR(r.amount)]),
          ...report.expenses.map((r) => ["Beban", r.code, r.name, formatIDR(r.amount)]),
        ],
        summaryRows: [
          ["Total Pendapatan", formatIDR(report.summary.totalRevenue)],
          ["Laba Kotor", formatIDR(report.summary.grossProfit)],
          ["Total Beban Operasional", formatIDR(report.summary.totalExpenses)],
          ["LABA BERSIH", formatIDR(report.summary.netProfit)],
        ],
      });
      return new NextResponse(Buffer.from(pdfBytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="laba-rugi-${from}-sd-${to}.pdf"`,
        },
      });
    }

    return okResponse(report);
  } catch (error) {
    return handleApiError(error);
  }
}
