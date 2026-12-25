import { prisma } from "../../db";
import { writeAuditLog } from "../../lib/audit";
import type { BusinessContext } from "../../lib/auth";
import { parseDateOnly } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { dec } from "../../lib/money";
import { generateDocumentNumber } from "../../lib/numbering";
import type { CreateDeliveryNoteInput } from "@/shared/schemas/phase2b";

export async function createDeliveryNote(
  ctx: BusinessContext,
  input: CreateDeliveryNoteInput
) {
  const businessId = ctx.business.id;
  const deliveryDate = parseDateOnly(input.deliveryDate);

  return prisma.$transaction(async (tx) => {
    const contact = await tx.contact.findFirst({
      where: { id: input.contactId, businessId, isActive: true },
      select: { id: true, address: true },
    });
    if (!contact) throw new AppError("NOT_FOUND", "Pelanggan tidak ditemukan.", 404);

    if (input.invoiceId) {
      const inv = await tx.invoice.findFirst({
        where: { id: input.invoiceId, businessId },
        select: { id: true },
      });
      if (!inv) throw new AppError("NOT_FOUND", "Invoice referensi tidak ditemukan.", 404);
    }

    const deliveryNo = await generateDocumentNumber(
      tx,
      businessId,
      "DELIVERY_NOTE",
      deliveryDate
    );

    const created = await tx.deliveryNote.create({
      data: {
        businessId,
        deliveryNo,
        invoiceId: input.invoiceId || null,
        contactId: contact.id,
        deliveryDate,
        status: "DRAFT",
        driverName: input.driverName || null,
        vehicleNo: input.vehicleNo || null,
        shippingAddress: input.shippingAddress || contact.address || null,
        notes: input.notes || null,
        createdBy: ctx.user.id,
        items: {
          create: input.items.map((it, idx) => ({
            productId: it.productId || null,
            sortOrder: idx,
            itemName: it.itemName,
            quantity: dec(it.quantity).toFixed(4),
            unit: it.unit || "pcs",
            notes: it.notes || null,
          })),
        },
      },
      include: { contact: true, items: true, invoice: { select: { invoiceNo: true } } },
    });

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "DELIVERY_NOTE_CREATED",
      entityType: "DeliveryNote",
      entityId: created.id,
      after: { deliveryNo },
    });

    return created;
  });
}

export async function markDeliveryNoteDelivered(ctx: BusinessContext, id: string) {
  const dn = await prisma.deliveryNote.findFirst({
    where: { id, businessId: ctx.business.id },
  });
  if (!dn) throw new AppError("NOT_FOUND", "Surat Jalan tidak ditemukan.", 404);
  if (dn.status !== "DRAFT") {
    throw new AppError("INVALID_STATUS", "Hanya Surat Jalan DRAFT yang dapat ditandai terkirim.", 409);
  }
  return prisma.deliveryNote.update({
    where: { id: dn.id },
    data: { status: "DELIVERED", deliveredAt: new Date() },
  });
}

export async function voidDeliveryNote(ctx: BusinessContext, id: string, reason: string) {
  const dn = await prisma.deliveryNote.findFirst({
    where: { id, businessId: ctx.business.id },
  });
  if (!dn) throw new AppError("NOT_FOUND", "Surat Jalan tidak ditemukan.", 404);
  if (dn.status === "VOID") {
    throw new AppError("ALREADY_VOID", "Surat Jalan sudah dibatalkan.", 409);
  }
  const updated = await prisma.deliveryNote.update({
    where: { id: dn.id },
    data: { status: "VOID", notes: dn.notes ? `${dn.notes}\n[VOID] ${reason}` : `[VOID] ${reason}` },
  });
  await writeAuditLog(prisma, {
    businessId: ctx.business.id,
    userId: ctx.user.id,
    action: "DELIVERY_NOTE_VOIDED",
    entityType: "DeliveryNote",
    entityId: dn.id,
    after: { status: "VOID", reason },
  });
  return updated;
}
