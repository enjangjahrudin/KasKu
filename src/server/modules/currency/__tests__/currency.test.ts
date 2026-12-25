import { describe, expect, it } from "vitest";
import { convertToBaseCurrency } from "../service";

describe("multi-currency conversion helper", () => {
  it("converts foreign currency to base currency with Decimal.js precision", () => {
    expect(convertToBaseCurrency("125.50", "16200.25")).toBe("2033131.38");
    expect(convertToBaseCurrency("1000", "1")).toBe("1000.00");
    expect(convertToBaseCurrency("50.00", "11850.00")).toBe("592500.00");
  });
});
