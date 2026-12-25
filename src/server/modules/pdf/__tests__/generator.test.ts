import { describe, expect, it } from "vitest";
import {
  generateInvoicePdf,
  generatePaymentReceiptPdf,
  generateReportPdf,
} from "../generator";

describe("PDF generator (pdf-lib)", () => {
  it("generates a valid invoice PDF buffer", async () => {
    const bytes = await generateInvoicePdf(
      {
        docType: "INVOICE",
        invoiceNo: "INV/2026/12/0001",
        status: "SENT",
        issueDate: "2026-12-24",
        dueDate: "2027-01-07",
        subtotal: "5000000.00",
        discountAmount: "0.00",
        taxAmount: "550000.00",
        withholdingAmount: "0.00",
        shippingAmount: "0.00",
        totalAmount: "5550000.00",
        paidAmount: "0.00",
        balanceDue: "5550000.00",
        notes: "Terima kasih atas kerja sama Anda.",
        contact: {
          name: "Budi Santoso",
          companyName: "PT Nusantara Maju",
          address: "Jakarta",
          phone: "6281234567890",
        },
        items: [
          {
            itemName: "Jasa Pembuatan Aplikasi",
            quantity: "1",
            unit: "paket",
            unitPrice: "5000000.00",
            discountAmount: "0.00",
            lineTotal: "5000000.00",
          },
        ],
      },
      { name: "Studio Kasku", brandColor: "#0F766E" },
      [
        {
          name: "BCA",
          bankName: "BCA",
          accountNumber: "1234567890",
          accountHolder: "Studio Kasku",
        },
      ]
    );

    expect(bytes.length).toBeGreaterThan(500);
    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
  });

  it("generates a valid payment receipt PDF buffer", async () => {
    const bytes = await generatePaymentReceiptPdf(
      {
        paymentNo: "PAY/2026/12/0001",
        paymentDate: "2026-12-24",
        amount: "2000000.00",
        withholdingTaxAmount: "0.00",
        method: "BANK_TRANSFER",
        walletName: "BCA Operasional",
        contactName: "PT Nusantara Maju",
        allocations: [{ label: "INV/2026/12/0001", amount: "2000000.00" }],
      },
      { name: "Studio Kasku", brandColor: "#0F766E" }
    );

    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
  });

  it("generates a valid financial report PDF buffer", async () => {
    const bytes = await generateReportPdf({
      title: "LAPORAN LABA RUGI",
      businessName: "Studio Kasku",
      subtitle: "Periode 2026-12-01 s.d. 2026-12-31",
      columns: ["Kelompok", "Kode", "Akun", "Jumlah"],
      rows: [
        ["Pendapatan", "4101", "Pendapatan Jasa", "Rp 5.000.000"],
        ["Beban", "6103", "Listrik & Internet", "Rp 500.000"],
      ],
      summaryRows: [["LABA BERSIH", "Rp 4.500.000"]],
    });

    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
  });
});
