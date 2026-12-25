import { describe, expect, it } from "vitest";
import {
  addMoney,
  calculateInvoiceTotals,
  formatIDR,
  mulMoney,
  pctOf,
  subMoney,
  validateJournalBalance,
} from "../money";

describe("money helpers (Decimal.js)", () => {
  it("avoids binary floating-point drift on decimal additions", () => {
    expect(addMoney("0.10", "0.20").toFixed(2)).toBe("0.30");
    expect(subMoney("100.00", "99.99").toFixed(2)).toBe("0.01");
    expect(mulMoney("19.99", "3").toFixed(2)).toBe("59.97");
    expect(pctOf("5000000", "11").toFixed(2)).toBe("550000.00");
  });

  it("formats IDR currency cleanly", () => {
    expect(formatIDR("5550000")).toBe("Rp 5.550.000");
    expect(formatIDR("-125000.50")).toBe("-Rp 125.000,50");
    expect(formatIDR("1000", { withDecimals: true })).toBe("Rp 1.000,00");
  });

  it("calculates invoice totals with line discount, subtotal percent discount, PPN 11%, and shipping", () => {
    const result = calculateInvoiceTotals(
      [
        {
          quantity: 2,
          unitPrice: "1000000",
          discountAmount: "100000",
          taxRatePercent: 11,
          taxType: "ADDITIVE",
        },
        {
          quantity: 1,
          unitPrice: "500000",
          taxRatePercent: 2,
          taxType: "WITHHOLDING",
        },
      ],
      {
        discountType: "PERCENT",
        discountValue: 10,
        shippingAmount: "50000",
      }
    );

    // Subtotal gross = 2,000,000 + 500,000 = 2,500,000
    expect(result.subtotal.toFixed(2)).toBe("2500000.00");
    // Line discount = 100,000 -> netAfterLineDiscounts = 2,400,000
    expect(result.lineDiscountTotal.toFixed(2)).toBe("100000.00");
    // Subtotal 10% discount = 240,000
    expect(result.subtotalDiscountAmount.toFixed(2)).toBe("240000.00");
    expect(result.discountAmount.toFixed(2)).toBe("340000.00");
    // PPN 11% on line 1 net (1,900,000) = 209,000
    expect(result.taxAmount.toFixed(2)).toBe("209000.00");
    // PPh 23 2% on line 2 net (500,000) = 10,000
    expect(result.withholdingAmount.toFixed(2)).toBe("10000.00");
    // Total = 2,500,000 - 340,000 + 209,000 + 50,000 = 2,419,000
    expect(result.totalAmount.toFixed(2)).toBe("2419000.00");
  });

  it("validates balanced double-entry journal lines", () => {
    const res = validateJournalBalance([
      { accountId: "ar", debit: "5550000" },
      { accountId: "rev", credit: "5000000" },
      { accountId: "ppn", credit: "550000" },
    ]);
    expect(res.totalDebit.toFixed(2)).toBe("5550000.00");
    expect(res.totalCredit.toFixed(2)).toBe("5550000.00");
  });

  it("rejects imbalanced journal lines", () => {
    expect(() =>
      validateJournalBalance([
        { accountId: "ar", debit: "100000" },
        { accountId: "rev", credit: "99999.99" },
      ])
    ).toThrow(/tidak seimbang/i);
  });

  it("rejects journals with fewer than 2 lines, negative amounts, or both sides filled", () => {
    expect(() =>
      validateJournalBalance([{ accountId: "cash", debit: "1000" }])
    ).toThrow(/minimal memiliki 2 baris/i);

    expect(() =>
      validateJournalBalance([
        { accountId: "cash", debit: "-100" },
        { accountId: "rev", credit: "100" },
      ])
    ).toThrow(/negatif/i);

    expect(() =>
      validateJournalBalance([
        { accountId: "cash", debit: "100", credit: "100" },
        { accountId: "rev", credit: "100" },
      ])
    ).toThrow(/tepat salah satu sisi/i);
  });
});
