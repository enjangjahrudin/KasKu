import type { Prisma } from "@prisma/client";
import type { DbClient } from "../db";

export interface AuditLogInput {
  businessId: string;
  userId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
}

function toJsonValue(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export async function writeAuditLog(tx: DbClient, input: AuditLogInput) {
  return tx.auditLog.create({
    data: {
      businessId: input.businessId,
      userId: input.userId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      beforeJson: toJsonValue(input.before),
      afterJson: toJsonValue(input.after),
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent?.slice(0, 255) ?? null,
    },
  });
}
