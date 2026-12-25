import { describe, expect, it } from "vitest";
import { computeWeightedAverageCost } from "../service";

describe("weighted-average COGS (HPP) calculation", () => {
  it("uses incoming unit cost when existing stock is zero or negative", () => {
    expect(
      computeWeightedAverageCost({
        currentStock: 0,
        currentAvgCost: 0,
        qtyIn: 10,
        unitCostIn: "50000",
      })
    ).toBe("50000.00");

    expect(
      computeWeightedAverageCost({
        currentStock: -2,
        currentAvgCost: 40000,
        qtyIn: 10,
        unitCostIn: "55000",
      })
    ).toBe("55000.00");
  });

  it("computes accurate weighted-average cost after restocking at a different price", () => {
    // 10 @ 50,000 (= 500,000) + 10 @ 70,000 (= 700,000) -> 1,200,000 / 20 = 60,000
    expect(
      computeWeightedAverageCost({
        currentStock: 10,
        currentAvgCost: "50000",
        qtyIn: 10,
        unitCostIn: "70000",
      })
    ).toBe("60000.00");

    // 3 @ 100,000 (= 300,000) + 2 @ 125,000 (= 250,000) -> 550,000 / 5 = 110,000
    expect(
      computeWeightedAverageCost({
        currentStock: 3,
        currentAvgCost: "100000",
        qtyIn: 2,
        unitCostIn: "125000",
      })
    ).toBe("110000.00");
  });

  it("rounds fractional average costs cleanly to 2 decimals", () => {
    // (1 * 100 + 2 * 101) / 3 = 302 / 3 = 100.6666... -> 100.67
    expect(
      computeWeightedAverageCost({
        currentStock: 1,
        currentAvgCost: "100",
        qtyIn: 2,
        unitCostIn: "101",
      })
    ).toBe("100.67");
  });
});
