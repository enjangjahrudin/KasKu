import { NextResponse } from "next/server";
import { requireBusinessContext } from "@/server/lib/auth";
import { getMonthRange } from "@/server/lib/dates";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { toCsvBuffer } from "@/server/modules/reports/csv";
import { buildEfakturCsv, getTaxSummary } from "@/server/modules/reports/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "reports:financial");
    const url = new URL(req.url);
    const defaultRange = getMonthRange();
    const from = url.searchParams.get("from") || defaultRange.from;
    const to = url.searchParams.get("to") || defaultRange.to;
    const format = (url.searchParams.get("format") || "json").toLowerCase();

    const summary = await getTaxSummary(ctx.business.id, { from, to });

    if (format === "efaktur") {
      const csvStr = buildEfakturCsv(summary.outputVat);
      return new NextResponse(csvStr, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="efaktur-${from}-sd-${to}.csv"`,
        },
      });
    }

    if (format === "csv") {
      const rows: unknown[][] = [
        ...summary.outputVat.map((o) => ["PPN KELUARAN", o.issueDate, o.invoiceNo, o.customerName, o.dpp, o.ppn]),
        ...summary.inputVat.map((i) => ["PPN MASUKAN", i.expenseDate, i.expenseNo, i.supplierName, i.dpp, i.ppn]),
        ...summary.pph23.map((w) => ["PPH 23", w.paymentDate, w.paymentNo, w.customerName, "0.00", w.withholdingAmount]),
        ["RINGKASAN", "", "", `PPN (${summary.summary.vatStatus})`, "", summary.summary.netVat],
      ];
      const csv = toCsvBuffer(
        ["Jenis", "Tanggal", "No. Dokumen", "Pihak Terkait", "DPP (IDR)", "Pajak (IDR)"],
        rows
      );
      return new NextResponse(new Uint8Array(csv), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="rekap-pajak-${from}-sd-${to}.csv"`,
        },
      });
    }

    return okResponse(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
