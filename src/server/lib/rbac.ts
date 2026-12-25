import type { MemberRole } from "@prisma/client";
import { AppError } from "./errors";

export type Permission =
  | "business:settings"
  | "members:manage"
  | "period:lock"
  | "contacts:read"
  | "contacts:write"
  | "products:read"
  | "products:write"
  | "invoices:read"
  | "invoices:write"
  | "invoices:void"
  | "payments:read"
  | "payments:write"
  | "payments:void"
  | "cashbook:read"
  | "cashbook:write"
  | "cashbook:transfer"
  | "cashbook:void"
  | "expenses:read"
  | "expenses:write"
  | "expenses:void"
  | "reports:financial"
  | "reports:export"
  | "audit:read";

const OWNER_PERMISSIONS: Permission[] = [
  "business:settings",
  "members:manage",
  "period:lock",
  "contacts:read",
  "contacts:write",
  "products:read",
  "products:write",
  "invoices:read",
  "invoices:write",
  "invoices:void",
  "payments:read",
  "payments:write",
  "payments:void",
  "cashbook:read",
  "cashbook:write",
  "cashbook:transfer",
  "cashbook:void",
  "expenses:read",
  "expenses:write",
  "expenses:void",
  "reports:financial",
  "reports:export",
  "audit:read",
];

export const ROLE_PERMISSIONS: Record<MemberRole, ReadonlySet<Permission>> = {
  OWNER: new Set(OWNER_PERMISSIONS),
  FINANCE: new Set([
    "contacts:read",
    "contacts:write",
    "products:read",
    "products:write",
    "invoices:read",
    "invoices:write",
    "invoices:void",
    "payments:read",
    "payments:write",
    "payments:void",
    "cashbook:read",
    "cashbook:write",
    "cashbook:transfer",
    "cashbook:void",
    "expenses:read",
    "expenses:write",
    "expenses:void",
    "reports:financial",
    "reports:export",
    "audit:read",
  ]),
  STAFF: new Set([
    "contacts:read",
    "contacts:write",
    "products:read",
    "invoices:read",
    "invoices:write",
    "cashbook:read",
    "cashbook:write",
    "expenses:read",
    "expenses:write",
  ]),
  VIEWER: new Set([
    "contacts:read",
    "products:read",
    "invoices:read",
    "payments:read",
    "cashbook:read",
    "expenses:read",
    "reports:financial",
    "reports:export",
    "audit:read",
  ]),
};

export function hasPermission(role: MemberRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function assertPermission(role: MemberRole, permission: Permission): void {
  if (!hasPermission(role, permission)) {
    throw new AppError(
      "FORBIDDEN",
      "Anda tidak memiliki izin untuk melakukan tindakan ini.",
      403,
      { role, requiredPermission: permission }
    );
  }
}
