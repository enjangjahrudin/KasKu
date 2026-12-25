import { describe, expect, it } from "vitest";
import { validateJournalBalance } from "@/server/lib/money";
import { buildPaymentJournalLines } from "../service";

describe("payments double-entry journal builder", () => {
  it("posts balanced AR receipt with PPh 23 withholding tax", () => {
    const lines = buildPaymentJournalLines({
      direction: "IN",
      walletAccountId: "acc-bca",
      arOrApAccountId: "acc-ar",
      withholdingAccountId: "acc-pph23",
      cashAmount: "4900000.00",
      withholdingAmount: "100000.00",
      contactId: "c-1",
      paymentNo: "PAY/2026/12/0001",
    });

    const balanced = validateJournalBalance(lines);
    expect(balanced.totalDebit.toFixed(2)).toBe("5000000.00");
    expect(balanced.totalCredit.toFixed(2)).toBe("5000000.00");
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ accountId: "acc-bca", debit: "4900000.00" }),
        expect.objectContaining({ accountId: "acc-pph23", debit: "100000.00" }),
        expect.objectContaining({ accountId: "acc-ar", credit: "5000000.00" }),
      ])
    );
  });

  it("posts balanced AP expense settlement payment", () => {
    const lines = buildPaymentJournalLines({
      direction: "OUT",
      walletAccountId: "acc-cash",
      arOrApAccountId: "acc-ap",
      cashAmount: "1500000.00",
      withholdingAmount: "0.00",
      contactId: "sup-1",
      paymentNo: "PAY/2026/12/0002",
    });

    const balanced = validateJournalBalance(lines);
    expect(balanced.totalDebit.toFixed(2)).toBe("1500000.00");
    expect(balanced.totalCredit.toFixed(2)).toBe("1500000.00");
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ accountId: "acc-ap", debit: "1500000.00" }),
        expect.objectContaining({ accountId: "acc-cash", credit: "1500000.00" }),
      ])
    );
  });
});
