import { NextResponse } from "next/server";
import { requireBusinessContext } from "@/server/lib/auth";
import { getMonthRange } from "@/server/lib/dates";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { formatIDR } from "@/server/lib/money";
import { generateReportPdf } from "@/server/modules/pdf/generator";
import { toCsvBuffer } from "@/server/modules/reports/csv";
import { getCashFlow } from "@/server/modules/reports/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "reports:financial");
    const url = new URL(req.url);
    const defaultRange = getMonthRange();
    const from = url.searchParams.get("from") || defaultRange.from;
    const to = url.searchParams.get("to") || defaultRange.to;
    const format = (url.searchParams.get("format") || "json").toLowerCase();

    const report = await getCashFlow(ctx.business.id, { from, to });

    if (format === "csv") {
      const rows: unknown[][] = [
        ["SALDO AWAL", "Saldo Kas Awal", report.openingCash],
        ...report.inflows.map((i) => ["KAS MASUK", i.label, i.amount]),
        ...report.outflows.map((o) => ["KAS KELUAR", o.label, o.amount]),
        ["RINGKASAN", "Total Kas Masuk", report.totalInflow],
        ["RINGKASAN", "Total Kas Keluar", report.totalOutflow],
        ["RINGKASAN", "Arus Kas Bersih", report.netCashFlow],
        ["SALDO AKHIR", "Saldo Kas Akhir", report.closingCash],
      ];
      const csv = toCsvBuffer(["Tipe", "Kategori / Akun", "Jumlah (IDR)"], rows);
      return new NextResponse(new Uint8Array(csv), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="arus-kas-${from}-sd-${to}.csv"`,
        },
      });
    }

    if (format === "pdf") {
      const pdfBytes = await generateReportPdf({
        title: "LAPORAN ARUS KAS",
        businessName: ctx.business.name,
        subtitle: `Periode ${from} s.d. ${to}`,
        brandColor: ctx.business.brandColor,
        columns: ["Tipe", "Kategori / Akun", "Jumlah"],
        rows: [
          ...report.inflows.map((i) => ["Kas Masuk", i.label, formatIDR(i.amount)]),
          ...report.outflows.map((o) => ["Kas Keluar", o.label, formatIDR(o.amount)]),
        ],
        summaryRows: [
          ["Saldo Kas Awal", formatIDR(report.openingCash)],
          ["Total Kas Masuk", formatIDR(report.totalInflow)],
          ["Total Kas Keluar", formatIDR(report.totalOutflow)],
          ["Arus Kas Bersih", formatIDR(report.netCashFlow)],
          ["SALDO KAS AKHIR", formatIDR(report.closingCash)],
        ],
      });
      return new NextResponse(Buffer.from(pdfBytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="arus-kas-${from}-sd-${to}.pdf"`,
        },
      });
    }

    return okResponse(report);
  } catch (error) {
    return handleApiError(error);
  }
}
