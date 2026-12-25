import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/db", () => ({
  prisma: {
    account: {
      findMany: vi.fn().mockResolvedValue([
        { id: "acc-cash", code: "1101", name: "Kas Tunai", category: "ASSET" },
        { id: "acc-ar", code: "1201", name: "Piutang Usaha", category: "ASSET" },
        { id: "acc-ap", code: "2101", name: "Utang Usaha", category: "LIABILITY" },
        { id: "acc-eq", code: "3102", name: "Saldo Awal Ekuitas", category: "EQUITY" },
        { id: "acc-rev", code: "4101", name: "Pendapatan Jasa", category: "REVENUE" },
        { id: "acc-exp", code: "6103", name: "Listrik & Internet", category: "EXPENSE" },
      ]),
    },
    journalLine: {
      groupBy: vi.fn().mockImplementation(async (args: { where?: { journalEntry?: { entryDate?: { lt?: Date } } } }) => {
        // Opening sums (< from) empty for clean period test
        if (args.where?.journalEntry?.entryDate?.lt) return [];
        return [
          { accountId: "acc-cash", _sum: { debit: "15000000.00", credit: "2000000.00" } }, // Net 13,000,000
          { accountId: "acc-ar", _sum: { debit: "5000000.00", credit: "0.00" } },         // Net 5,000,000 -> Total Asset = 18,000,000
          { accountId: "acc-ap", _sum: { debit: "0.00", credit: "1000000.00" } },         // Liability = 1,000,000
          { accountId: "acc-eq", _sum: { debit: "0.00", credit: "10000000.00" } },        // Equity = 10,000,000
          { accountId: "acc-rev", _sum: { debit: "0.00", credit: "10000000.00" } },       // Revenue = 10,000,000
          { accountId: "acc-exp", _sum: { debit: "3000000.00", credit: "0.00" } },        // Expense = 3,000,000 -> Net Earnings = 7,000,000
        ];
      }),
    },
  },
}));

import { getBalanceSheet, getTrialBalance } from "../service";

describe("balance sheet & trial balance reports", () => {
  it("computes a balanced Neraca including current period earnings", async () => {
    const bs = await getBalanceSheet("biz-1", "2026-12-31");

    expect(bs.summary.totalAssets).toBe("18000000.00");
    expect(bs.summary.totalLiabilities).toBe("1000000.00");
    expect(bs.summary.currentEarnings).toBe("7000000.00");
    expect(bs.summary.totalEquity).toBe("17000000.00");
    expect(bs.summary.totalLiabilitiesAndEquity).toBe("18000000.00");
    expect(bs.summary.isBalanced).toBe(true);
  });

  it("computes a balanced Neraca Saldo", async () => {
    const tb = await getTrialBalance("biz-1", {
      from: "2026-12-01",
      to: "2026-12-31",
    });

    expect(tb.totals.periodDebit).toBe("23000000.00");
    expect(tb.totals.periodCredit).toBe("23000000.00");
    expect(tb.totals.endingDebit).toBe("21000000.00");
    expect(tb.totals.endingCredit).toBe("21000000.00");
    expect(tb.totals.isBalanced).toBe(true);
  });
});
