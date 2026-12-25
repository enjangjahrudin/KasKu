import { describe, expect, it } from "vitest";
import { buildEfakturCsv } from "../service";

describe("e-Faktur DJP CSV export", () => {
  it("generates FK header and OF item rows cleanly", () => {
    const csv = buildEfakturCsv([
      {
        invoiceNo: "INV/2026/12/0007",
        issueDate: "2026-12-25",
        customerName: "PT Nusantara Jaya",
        customerNpwp: "01.234.567.8-901.000",
        dpp: "5000000.00",
        ppn: "550000.00",
        items: [
          {
            itemName: "Jasa Pengembangan Web",
            unitPrice: "5000000.00",
            quantity: "1",
            lineTotal: "5000000.00",
            taxAmount: "550000.00",
          },
        ],
      },
    ]);

    expect(csv.startsWith("\uFEFFFK,KD_JENIS_TRANSAKSI")).toBe(true);
    expect(csv).toContain("FK,01,0,");
    expect(csv).toContain('"PT Nusantara Jaya"');
    expect(csv).toContain("5000000,550000");
    expect(csv).toContain("25/12/2026");
    expect(csv).toContain('OF,"Jasa Pengembangan Web"');
  });
});
