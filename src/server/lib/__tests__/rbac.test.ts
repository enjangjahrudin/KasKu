import { describe, expect, it } from "vitest";
import { assertPermission, hasPermission } from "../rbac";

describe("RBAC permissions matrix", () => {
  it("grants full permissions to OWNER", () => {
    expect(hasPermission("OWNER", "business:settings")).toBe(true);
    expect(hasPermission("OWNER", "members:manage")).toBe(true);
    expect(hasPermission("OWNER", "period:lock")).toBe(true);
    expect(hasPermission("OWNER", "invoices:void")).toBe(true);
    expect(hasPermission("OWNER", "reports:financial")).toBe(true);
  });

  it("grants financial ops but blocks admin settings for FINANCE", () => {
    expect(hasPermission("FINANCE", "invoices:void")).toBe(true);
    expect(hasPermission("FINANCE", "cashbook:transfer")).toBe(true);
    expect(hasPermission("FINANCE", "reports:financial")).toBe(true);
    expect(hasPermission("FINANCE", "business:settings")).toBe(false);
    expect(hasPermission("FINANCE", "members:manage")).toBe(false);
    expect(hasPermission("FINANCE", "period:lock")).toBe(false);
  });

  it("restricts STAFF from financial reports, voids, and transfers", () => {
    expect(hasPermission("STAFF", "invoices:write")).toBe(true);
    expect(hasPermission("STAFF", "expenses:write")).toBe(true);
    expect(hasPermission("STAFF", "reports:financial")).toBe(false);
    expect(hasPermission("STAFF", "invoices:void")).toBe(false);
    expect(hasPermission("STAFF", "cashbook:transfer")).toBe(false);
    expect(() => assertPermission("STAFF", "reports:financial")).toThrow(
      /tidak memiliki izin/i
    );
  });

  it("keeps VIEWER strictly read-only", () => {
    expect(hasPermission("VIEWER", "reports:financial")).toBe(true);
    expect(hasPermission("VIEWER", "reports:export")).toBe(true);
    expect(hasPermission("VIEWER", "audit:read")).toBe(true);
    expect(hasPermission("VIEWER", "invoices:write")).toBe(false);
    expect(hasPermission("VIEWER", "cashbook:write")).toBe(false);
    expect(hasPermission("VIEWER", "payments:write")).toBe(false);
  });
});
