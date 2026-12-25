import { describe, expect, it } from "vitest";
import { validateJournalBalance } from "@/server/lib/money";
import {
  buildInvoiceIssueJournalLines,
  buildWhatsAppShareUrl,
} from "../service";

describe("invoices domain helpers", () => {
  it("builds balanced double-entry journal lines with discounts, PPN 11%, and shipping", () => {
    const lines = buildInvoiceIssueJournalLines({
      arAccountId: "acc-ar",
      salesDefaultAccountId: "acc-sales",
      discountAccountId: "acc-disc",
      // Gross: 2,000,000 + 500,000 = 2,500,000; Shipping: 50,000
      // Discount: 340,000; PPN: 209,000
      // Total AR: 2,500,000 - 340,000 + 209,000 + 50,000 = 2,419,000
      totalAmount: "2419000.00",
      discountAmount: "340000.00",
      shippingAmount: "50000.00",
      contactId: "contact-1",
      invoiceNo: "INV/2026/12/0001",
      items: [
        {
          itemName: "Jasa Web",
          quantity: "2",
          unitPrice: "1000000.00",
          incomeAccountId: null,
          taxAmount: "209000.00",
          taxSalesAccountId: "acc-ppn-out",
        },
        {
          itemName: "Maintenance",
          quantity: "1",
          unitPrice: "500000.00",
          incomeAccountId: "acc-sales-2",
          taxAmount: "0.00",
          taxSalesAccountId: null,
        },
      ],
    });

    const balanced = validateJournalBalance(lines);
    // DR: 2,419,000 (AR) + 340,000 (Discount) = 2,759,000
    // CR: 2,050,000 (Sales + Shipping) + 500,000 (Sales 2) + 209,000 (PPN) = 2,759,000
    expect(balanced.totalDebit.toFixed(2)).toBe("2759000.00");
    expect(balanced.totalCredit.toFixed(2)).toBe("2759000.00");
  });

  it("builds normalized WhatsApp share link with public URL", () => {
    const url = buildWhatsAppShareUrl({
      phone: "0812-3456-7890",
      businessName: "Studio Kasku",
      docType: "INVOICE",
      invoiceNo: "INV/2026/12/0005",
      totalAmount: "5550000.00",
      balanceDue: "2550000.00",
      dueDate: "2027-01-07",
      publicUrl: "https://kasku.local/p/inv/abc123",
      isReminder: true,
    });

    expect(url.startsWith("https://wa.me/6281234567890?text=")).toBe(true);
    const decoded = decodeURIComponent(url.split("?text=")[1]);
    expect(decoded).toContain("INV/2026/12/0005");
    expect(decoded).toContain("Rp 2.550.000");
    expect(decoded).toContain("https://kasku.local/p/inv/abc123");
  });
});
