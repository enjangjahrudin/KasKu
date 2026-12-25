import type { Prisma } from "@prisma/client";
import { prisma } from "../../db";
import { writeAuditLog } from "../../lib/audit";
import type { BusinessContext } from "../../lib/auth";
import { formatDateISO, parseDateOnly } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { toMoneyString } from "../../lib/money";
import type { InvoiceItemInput } from "@/shared/schemas/invoices";
import type { CreateRecurringInvoiceInput } from "@/shared/schemas/phase2";
import { createInvoice } from "../invoices/service";

export type RecurringFrequencyCode =
  | "WEEKLY"
  | "MONTHLY"
  | "QUARTERLY"
  | "YEARLY";

/**
 * Pure helper untuk memajukan jadwal berikutnya dengan clamp akhir bulan
 * (contoh: 31 Jan + MONTHLY -> 28 Feb / 29 Feb pada tahun kabisat).
 */
export function advanceNextRunDate(
  date: Date,
  frequency: RecurringFrequencyCode
): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();

  if (frequency === "WEEKLY") {
    return new Date(Date.UTC(year, month, day + 7));
  }

  const monthsToAdd =
    frequency === "MONTHLY" ? 1 : frequency === "QUARTERLY" ? 3 : 12;

  const targetMonthIndex = month + monthsToAdd;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0)
  ).getUTCDate();

  return new Date(
    Date.UTC(targetYear, targetMonth, Math.min(day, lastDayOfTargetMonth))
  );
}

export async function createRecurringInvoice(
  ctx: BusinessContext,
  input: CreateRecurringInvoiceInput
) {
  const businessId = ctx.business.id;
  const contact = await prisma.contact.findFirst({
    where: { id: input.contactId, businessId, isActive: true },
    select: { id: true },
  });
  if (!contact) {
    throw new AppError("NOT_FOUND", "Pelanggan tidak ditemukan.", 404);
  }

  if (input.costCenterId) {
    const cc = await prisma.costCenter.findFirst({
      where: { id: input.costCenterId, businessId },
      select: { id: true },
    });
    if (!cc) {
      throw new AppError("NOT_FOUND", "Cost center / proyek tidak ditemukan.", 404);
    }
  }

  const created = await prisma.recurringInvoice.create({
    data: {
      businessId,
      contactId: contact.id,
      costCenterId: input.costCenterId || null,
      title: input.title,
      frequency: input.frequency,
      nextRunDate: parseDateOnly(input.nextRunDate),
      endDate: input.endDate ? parseDateOnly(input.endDate) : null,
      autoIssue: input.autoIssue,
      paymentTermDays: input.paymentTermDays,
      discountType: input.discountType ?? null,
      discountValue: toMoneyString(input.discountValue),
      shippingAmount: toMoneyString(input.shippingAmount),
      notes: input.notes || null,
      terms: input.terms || null,
      itemsJson: input.items as unknown as Prisma.InputJsonValue,
      isActive: true,
      createdBy: ctx.user.id,
    },
    include: {
      contact: { select: { id: true, name: true, companyName: true } },
    },
  });

  await writeAuditLog(prisma, {
    businessId,
    userId: ctx.user.id,
    action: "RECURRING_CREATED",
    entityType: "RecurringInvoice",
    entityId: created.id,
    after: {
      title: created.title,
      frequency: created.frequency,
      nextRunDate: formatDateISO(created.nextRunDate),
    },
  });

  return created;
}

export async function runDueRecurringInvoices(options?: {
  businessId?: string;
  actorUserId?: string;
}) {
  const today = new Date();
  const todayDateOnly = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );

  const dueSchedules = await prisma.recurringInvoice.findMany({
    where: {
      isActive: true,
      nextRunDate: { lte: todayDateOnly },
      ...(options?.businessId ? { businessId: options.businessId } : {}),
    },
    include: {
      business: true,
      creator: true,
    },
    orderBy: { nextRunDate: "asc" },
  });

  const generated: Array<{
    scheduleId: string;
    invoiceId: string;
    invoiceNo: string;
    title: string;
  }> = [];

  for (const sched of dueSchedules) {
    if (sched.endDate && sched.nextRunDate > sched.endDate) {
      await prisma.recurringInvoice.update({
        where: { id: sched.id },
        data: { isActive: false },
      });
      continue;
    }

    const runDate = sched.nextRunDate;
    const dueDate = new Date(
      runDate.getTime() + sched.paymentTermDays * 24 * 60 * 60 * 1000
    );

    const syntheticCtx: BusinessContext = {
      user: sched.creator,
      business: sched.business,
      membership: {
        id: "recurring-system",
        businessId: sched.businessId,
        userId: sched.createdBy,
        role: "OWNER",
        status: "ACTIVE",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      role: "OWNER",
    };

    const items = sched.itemsJson as unknown as InvoiceItemInput[];
    const createdInvoice = await createInvoice(syntheticCtx, {
      docType: "INVOICE",
      contactId: sched.contactId,
      costCenterId: sched.costCenterId || null,
      issueDate: formatDateISO(runDate),
      dueDate: formatDateISO(dueDate),
      discountType: sched.discountType ?? null,
      discountValue: sched.discountValue.toString(),
      shippingAmount: sched.shippingAmount.toString(),
      notes: sched.notes || `Jadwal otomatis: ${sched.title}`,
      terms: sched.terms || "",
      items,
      issueImmediately: sched.autoIssue,
    });

    const nextDate = advanceNextRunDate(runDate, sched.frequency);
    const shouldDeactivate = Boolean(sched.endDate && nextDate > sched.endDate);

    await prisma.recurringInvoice.update({
      where: { id: sched.id },
      data: {
        lastRunDate: runDate,
        nextRunDate: nextDate,
        isActive: !shouldDeactivate,
      },
    });

    await writeAuditLog(prisma, {
      businessId: sched.businessId,
      userId: options?.actorUserId ?? sched.createdBy,
      action: "RECURRING_EXECUTED",
      entityType: "RecurringInvoice",
      entityId: sched.id,
      after: {
        invoiceId: createdInvoice.id,
        invoiceNo: createdInvoice.invoiceNo,
        nextRunDate: formatDateISO(nextDate),
        isActive: !shouldDeactivate,
      },
    });

    generated.push({
      scheduleId: sched.id,
      invoiceId: createdInvoice.id,
      invoiceNo: createdInvoice.invoiceNo,
      title: sched.title,
    });
  }

  return { generatedCount: generated.length, invoices: generated };
}
