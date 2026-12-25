import { NextResponse } from "next/server";
import { requireBusinessContext } from "@/server/lib/auth";
import { formatDateISO } from "@/server/lib/dates";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { formatIDR } from "@/server/lib/money";
import { generateReportPdf } from "@/server/modules/pdf/generator";
import { toCsvBuffer } from "@/server/modules/reports/csv";
import { getBalanceSheet } from "@/server/modules/reports/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "reports:financial");
    const url = new URL(req.url);
    const asOf = url.searchParams.get("asOf") || formatDateISO(new Date());
    const format = (url.searchParams.get("format") || "json").toLowerCase();

    const report = await getBalanceSheet(ctx.business.id, asOf);

    if (format === "csv") {
      const rows: unknown[][] = [
        ...report.assets.map((r) => ["ASET", r.code, r.name, r.amount]),
        ...report.liabilities.map((r) => ["KEWAJIBAN", r.code, r.name, r.amount]),
        ...report.equity.map((r) => ["EKUITAS", r.code, r.name, r.amount]),
        ["RINGKASAN", "", "Total Aset", report.summary.totalAssets],
        ["RINGKASAN", "", "Total Kewajiban", report.summary.totalLiabilities],
        ["RINGKASAN", "", "Total Ekuitas", report.summary.totalEquity],
        ["RINGKASAN", "", "Total Kewajiban + Ekuitas", report.summary.totalLiabilitiesAndEquity],
      ];
      const csv = toCsvBuffer(["Kelompok", "Kode Akun", "Nama Akun", "Jumlah (IDR)"], rows);
      return new NextResponse(new Uint8Array(csv), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="neraca-${asOf}.csv"`,
        },
      });
    }

    if (format === "pdf") {
      const pdfBytes = await generateReportPdf({
        title: "LAPORAN NERACA (BALANCE SHEET)",
        businessName: ctx.business.name,
        subtitle: `Per tanggal ${asOf}`,
        brandColor: ctx.business.brandColor,
        columns: ["Kelompok", "Kode", "Akun", "Saldo"],
        rows: [
          ...report.assets.map((r) => ["Aset", r.code, r.name, formatIDR(r.amount)]),
          ...report.liabilities.map((r) => ["Kewajiban", r.code, r.name, formatIDR(r.amount)]),
          ...report.equity.map((r) => ["Ekuitas", r.code, r.name, formatIDR(r.amount)]),
        ],
        summaryRows: [
          ["TOTAL ASET", formatIDR(report.summary.totalAssets)],
          ["TOTAL KEWAJIBAN", formatIDR(report.summary.totalLiabilities)],
          ["TOTAL EKUITAS", formatIDR(report.summary.totalEquity)],
          ["KEWAJIBAN + EKUITAS", formatIDR(report.summary.totalLiabilitiesAndEquity)],
        ],
      });
      return new NextResponse(Buffer.from(pdfBytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="neraca-${asOf}.pdf"`,
        },
      });
    }

    return okResponse(report);
  } catch (error) {
    return handleApiError(error);
  }
}
