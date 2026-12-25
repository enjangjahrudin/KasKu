import { describe, expect, it } from "vitest";
import { advanceNextRunDate } from "../service";

describe("recurring invoice schedule date advancement", () => {
  it("advances WEEKLY by exactly 7 days", () => {
    const next = advanceNextRunDate(new Date("2026-12-24T00:00:00Z"), "WEEKLY");
    expect(next.toISOString().slice(0, 10)).toBe("2026-12-31");
  });

  it("clamps MONTHLY end-of-month dates for non-leap and leap years", () => {
    const nonLeap = advanceNextRunDate(new Date("2026-01-31T00:00:00Z"), "MONTHLY");
    expect(nonLeap.toISOString().slice(0, 10)).toBe("2026-02-28");

    const leap = advanceNextRunDate(new Date("2024-01-31T00:00:00Z"), "MONTHLY");
    expect(leap.toISOString().slice(0, 10)).toBe("2024-02-29");
  });

  it("advances QUARTERLY by 3 months with clamping", () => {
    const next = advanceNextRunDate(new Date("2026-11-30T00:00:00Z"), "QUARTERLY");
    expect(next.toISOString().slice(0, 10)).toBe("2027-02-28");
  });

  it("advances YEARLY and clamps Feb 29 to Feb 28 on non-leap year", () => {
    const next = advanceNextRunDate(new Date("2024-02-29T00:00:00Z"), "YEARLY");
    expect(next.toISOString().slice(0, 10)).toBe("2025-02-28");
  });
});
