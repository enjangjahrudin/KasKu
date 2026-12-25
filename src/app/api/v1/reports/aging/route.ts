import { NextResponse } from "next/server";
import { requireBusinessContext } from "@/server/lib/auth";
import { formatDateISO } from "@/server/lib/dates";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { formatIDR } from "@/server/lib/money";
import { generateReportPdf } from "@/server/modules/pdf/generator";
import { toCsvBuffer } from "@/server/modules/reports/csv";
import { getAgingReport } from "@/server/modules/reports/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "reports:financial");
    const url = new URL(req.url);
    const asOf = url.searchParams.get("asOf") || formatDateISO(new Date());
    const format = (url.searchParams.get("format") || "json").toLowerCase();

    const report = await getAgingReport(ctx.business.id, asOf);

    if (format === "csv") {
      const rows: unknown[][] = [
        ...report.receivables.map((r) => [
          "PIUTANG",
          r.docNo,
          r.contactName,
          r.dueDate,
          r.daysOverdue,
          r.balanceDue,
        ]),
        ...report.payables.map((p) => [
          "UTANG",
          p.docNo,
          p.contactName,
          p.dueDate,
          p.daysOverdue,
          p.balanceDue,
        ]),
      ];
      const csv = toCsvBuffer(
        ["Jenis", "No. Dokumen", "Kontak", "Jatuh Tempo", "Lewat (Hari)", "Sisa (IDR)"],
        rows
      );
      return new NextResponse(new Uint8Array(csv), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="aging-${asOf}.csv"`,
        },
      });
    }

    if (format === "pdf") {
      const pdfBytes = await generateReportPdf({
        title: "LAPORAN AGING PIUTANG & UTANG",
        businessName: ctx.business.name,
        subtitle: `Per tanggal ${asOf}`,
        brandColor: ctx.business.brandColor,
        columns: ["Jenis", "Dokumen", "Kontak", "Jatuh Tempo", "Sisa"],
        rows: [
          ...report.receivables.map((r) => [
            "Piutang",
            r.docNo,
            r.contactName,
            r.dueDate,
            formatIDR(r.balanceDue),
          ]),
          ...report.payables.map((p) => [
            "Utang",
            p.docNo,
            p.contactName,
            p.dueDate,
            formatIDR(p.balanceDue),
          ]),
        ],
        summaryRows: [
          ["Total Piutang Belum Lunas", formatIDR(report.receivablesSummary.total)],
          ["Total Utang Belum Dibayar", formatIDR(report.payablesSummary.total)],
        ],
      });
      return new NextResponse(Buffer.from(pdfBytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="aging-${asOf}.pdf"`,
        },
      });
    }

    return okResponse(report);
  } catch (error) {
    return handleApiError(error);
  }
}
