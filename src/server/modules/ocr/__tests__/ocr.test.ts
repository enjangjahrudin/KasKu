import { describe, expect, it } from "vitest";
import { parseReceiptTextFallback } from "../adapter";

describe("smart receipt text OCR fallback parser", () => {
  it("extracts vendor, DD/MM/YYYY date, total amount, and category hint", () => {
    const raw = `PLN Pembayaran Listrik Kantor
Tanggal: 25/12/2026
Tagihan: Rp 450.000
Admin: Rp 2.500
Grand Total: Rp 452.500`;

    const draft = parseReceiptTextFallback(raw);
    expect(draft.source).toBe("SMART_PARSER");
    expect(draft.vendor).toBe("PLN Pembayaran Listrik Kantor");
    expect(draft.expenseDate).toBe("2026-12-25");
    expect(draft.amount).toBe("452500.00");
    expect(draft.categoryHint).toBe("Listrik, Air & Internet");
  });
});
