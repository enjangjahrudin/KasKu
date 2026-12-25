import { prisma } from "../../db";
import { writeAuditLog } from "../../lib/audit";
import type { BusinessContext } from "../../lib/auth";
import { parseDateOnly } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { addMoney, dec, mulMoney, pctOf, toMoneyString } from "../../lib/money";
import { generateDocumentNumber } from "../../lib/numbering";
import type { CreatePurchaseOrderInput } from "@/shared/schemas/phase2b";
import { postJournalEntry } from "../accounting/engine";
import {
  computeWeightedAverageCost,
  ensureInventoryAccounts,
} from "../inventory/service";

export async function createPurchaseOrder(
  ctx: BusinessContext,
  input: CreatePurchaseOrderInput
) {
  const businessId = ctx.business.id;
  const orderDate = parseDateOnly(input.orderDate);
  const expectedDate = input.expectedDate ? parseDateOnly(input.expectedDate) : null;

  return prisma.$transaction(async (tx) => {
    const contact = await tx.contact.findFirst({
      where: { id: input.contactId, businessId, isActive: true },
      select: { id: true },
    });
    if (!contact) {
      throw new AppError("NOT_FOUND", "Supplier tidak ditemukan.", 404);
    }

    const taxIds = [
      ...new Set(input.items.map((i) => i.taxRateId).filter(Boolean) as string[]),
    ];
    const taxRates = taxIds.length
      ? await tx.taxRate.findMany({ where: { id: { in: taxIds }, businessId, isActive: true } })
      : [];
    const taxMap = new Map(taxRates.map((t) => [t.id, t]));

    let subtotal = dec(0);
    let taxAmount = dec(0);

    const itemCreates = input.items.map((it, idx) => {
      const lineTotal = mulMoney(it.quantity, it.unitPrice);
      const tax = it.taxRateId ? taxMap.get(it.taxRateId) : undefined;
      const lineTax =
        tax && tax.taxType === "ADDITIVE"
          ? pctOf(lineTotal, tax.rate.toString())
          : dec(0);

      subtotal = addMoney(subtotal, lineTotal);
      taxAmount = addMoney(taxAmount, lineTax);

      return {
        productId: it.productId || null,
        sortOrder: idx,
        itemName: it.itemName,
        description: it.description || null,
        quantity: dec(it.quantity).toFixed(4),
        unit: it.unit || "pcs",
        unitPrice: toMoneyString(it.unitPrice),
        taxRateId: it.taxRateId || null,
        taxAmount: toMoneyString(lineTax),
        lineTotal: toMoneyString(lineTotal),
      };
    });

    const totalAmount = addMoney(subtotal, taxAmount);
    const poNo = await generateDocumentNumber(tx, businessId, "PURCHASE_ORDER", orderDate);

    const created = await tx.purchaseOrder.create({
      data: {
        businessId,
        poNo,
        contactId: contact.id,
        costCenterId: input.costCenterId || null,
        orderDate,
        expectedDate,
        status: "DRAFT",
        subtotal: toMoneyString(subtotal),
        taxAmount: toMoneyString(taxAmount),
        totalAmount: toMoneyString(totalAmount),
        notes: input.notes || null,
        createdBy: ctx.user.id,
        items: { create: itemCreates },
      },
      include: { contact: true, items: true },
    });

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "PO_CREATED",
      entityType: "PurchaseOrder",
      entityId: created.id,
      after: { poNo, totalAmount: toMoneyString(totalAmount) },
    });

    return created;
  });
}

export async function sendPurchaseOrder(ctx: BusinessContext, id: string) {
  const po = await prisma.purchaseOrder.findFirst({
    where: { id, businessId: ctx.business.id },
  });
  if (!po) throw new AppError("NOT_FOUND", "Purchase Order tidak ditemukan.", 404);
  if (po.status !== "DRAFT") {
    throw new AppError("INVALID_STATUS", "Hanya PO berstatus DRAFT yang dapat dikirim.", 409);
  }
  return prisma.purchaseOrder.update({
    where: { id: po.id },
    data: { status: "SENT" },
  });
}

/**
 * Menerima barang dari PO:
 * 1. Menambah stok & memperbarui HPP rata-rata tertimbang pada produk GOODS terlacak.
 * 2. Memposting SATU jurnal seimbang (DR Persediaan/HPP + PPN Masukan, CR Utang Usaha 2101).
 * 3. Membuat SATU tagihan utang di tabel Expense (linked journalEntryId) tanpa double-posting.
 */
export async function receivePurchaseOrder(ctx: BusinessContext, id: string) {
  const businessId = ctx.business.id;
  const today = new Date();
  const receivedDate = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );

  return prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findFirst({
      where: { id, businessId },
      include: {
        contact: { select: { id: true, name: true, paymentTermDays: true } },
        items: {
          include: {
            product: true,
            taxRate: { select: { id: true, taxType: true, purchaseAccountId: true } },
          },
          orderBy: { sortOrder: "asc" },
        },
      },
    });

    if (!po) throw new AppError("NOT_FOUND", "Purchase Order tidak ditemukan.", 404);
    if (po.status !== "DRAFT" && po.status !== "SENT") {
      throw new AppError(
        "INVALID_STATUS",
        "Hanya PO berstatus DRAFT atau SENT yang dapat diterima.",
        409
      );
    }

    const { inventoryAcc, cogsAcc } = await ensureInventoryAccounts(tx, businessId);
    const apAcc = await tx.account.findFirst({
      where: { businessId, systemKey: "AP_DEFAULT" },
    });
    if (!apAcc) {
      throw new AppError("MISSING_SYSTEM_ACCOUNT", "Akun Utang Usaha (2101) tidak ditemukan.", 500);
    }

    let invDebit = dec(0);
    let cogsDebit = dec(0);
    const taxDebitByAcc = new Map<string, ReturnType<typeof dec>>();

    const pendingMovements: Array<{
      productId: string;
      qty: ReturnType<typeof dec>;
      unitCost: string;
      totalCost: string;
      balanceAfter: string;
    }> = [];

    for (const item of po.items) {
      const lineTotalDec = dec(item.lineTotal.toString());
      if (item.product && item.product.type === "GOODS" && item.product.trackInventory) {
        const qtyDec = dec(item.quantity.toString());
        const currentStock = dec(item.product.currentStock.toString());
        const newStock = currentStock.plus(qtyDec);
        const newAvgCost = computeWeightedAverageCost({
          currentStock: currentStock.toString(),
          currentAvgCost: item.product.buyPrice.toString(),
          qtyIn: qtyDec.toString(),
          unitCostIn: item.unitPrice.toString(),
        });

        await tx.product.update({
          where: { id: item.product.id },
          data: {
            currentStock: newStock.toFixed(4),
            buyPrice: newAvgCost,
          },
        });

        pendingMovements.push({
          productId: item.product.id,
          qty: qtyDec,
          unitCost: toMoneyString(item.unitPrice.toString()),
          totalCost: toMoneyString(lineTotalDec),
          balanceAfter: newStock.toFixed(4),
        });
        invDebit = addMoney(invDebit, lineTotalDec);
      } else {
        cogsDebit = addMoney(cogsDebit, lineTotalDec);
      }

      const lineTax = dec(item.taxAmount.toString());
      if (lineTax.greaterThan(0) && item.taxRate?.taxType === "ADDITIVE") {
        const prev = taxDebitByAcc.get(item.taxRate.purchaseAccountId) ?? dec(0);
        taxDebitByAcc.set(item.taxRate.purchaseAccountId, addMoney(prev, lineTax));
      }
    }

    const totalStr = toMoneyString(po.totalAmount.toString());
    const lines: Array<{
      accountId: string;
      contactId?: string | null;
      debit?: string;
      credit?: string;
      description?: string;
    }> = [];

    if (invDebit.greaterThan(0)) {
      lines.push({
        accountId: inventoryAcc.id,
        contactId: po.contactId,
        debit: toMoneyString(invDebit),
        description: `Penerimaan persediaan ${po.poNo}`,
      });
    }
    if (cogsDebit.greaterThan(0)) {
      lines.push({
        accountId: cogsAcc.id,
        contactId: po.contactId,
        debit: toMoneyString(cogsDebit),
        description: `Pembelian ${po.poNo}`,
      });
    }
    for (const [accId, amt] of taxDebitByAcc.entries()) {
      lines.push({
        accountId: accId,
        contactId: po.contactId,
        debit: toMoneyString(amt),
        description: `PPN Masukan ${po.poNo}`,
      });
    }
    lines.push({
      accountId: apAcc.id,
      contactId: po.contactId,
      credit: totalStr,
      description: `Utang supplier ${po.poNo}`,
    });

    const journalEntry = await postJournalEntry(tx, {
      businessId,
      entryDate: receivedDate,
      referenceType: "EXPENSE",
      referenceId: po.id,
      memo: `Penerimaan Barang ${po.poNo}`,
      costCenterId: po.costCenterId,
      createdBy: ctx.user.id,
      lines,
    });

    for (const mv of pendingMovements) {
      await tx.stockMovement.create({
        data: {
          businessId,
          productId: mv.productId,
          movementDate: receivedDate,
          type: "IN_PURCHASE",
          quantityDelta: mv.qty.toFixed(4),
          unitCost: mv.unitCost,
          totalCost: mv.totalCost,
          balanceAfter: mv.balanceAfter,
          referenceType: "PURCHASE_ORDER",
          referenceId: po.id,
          notes: `Diterima dari ${po.poNo}`,
          journalEntryId: journalEntry.id,
          createdBy: ctx.user.id,
        },
      });
    }

    const expenseNo = await generateDocumentNumber(tx, businessId, "EXPENSE", receivedDate);
    const dueDate = new Date(
      receivedDate.getTime() + po.contact.paymentTermDays * 24 * 60 * 60 * 1000
    );

    const linkedExpense = await tx.expense.create({
      data: {
        businessId,
        expenseNo,
        expenseDate: receivedDate,
        dueDate,
        contactId: po.contactId,
        expenseAccountId: invDebit.greaterThan(0) ? inventoryAcc.id : cogsAcc.id,
        costCenterId: po.costCenterId,
        amount: toMoneyString(po.subtotal.toString()),
        taxAmount: toMoneyString(po.taxAmount.toString()),
        totalAmount: totalStr,
        paidAmount: "0.00",
        balanceDue: totalStr,
        paymentStatus: "UNPAID",
        description: `Tagihan Supplier ${po.poNo}`,
        journalEntryId: journalEntry.id,
        createdBy: ctx.user.id,
      },
    });

    const updatedPo = await tx.purchaseOrder.update({
      where: { id: po.id },
      data: {
        status: "RECEIVED",
        receivedAt: new Date(),
        expenseId: linkedExpense.id,
        journalEntryId: journalEntry.id,
      },
      include: { contact: true, expense: true },
    });

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "PO_RECEIVED",
      entityType: "PurchaseOrder",
      entityId: po.id,
      after: { status: "RECEIVED", expenseId: linkedExpense.id, journalEntryId: journalEntry.id },
    });

    return updatedPo;
  });
}

export async function voidPurchaseOrder(
  ctx: BusinessContext,
  id: string,
  reason: string
) {
  const po = await prisma.purchaseOrder.findFirst({
    where: { id, businessId: ctx.business.id },
  });
  if (!po) throw new AppError("NOT_FOUND", "Purchase Order tidak ditemukan.", 404);
  if (po.status === "VOID") throw new AppError("ALREADY_VOID", "PO sudah dibatalkan.", 409);
  if (po.status === "RECEIVED") {
    throw new AppError(
      "PO_ALREADY_RECEIVED",
      "PO yang sudah diterima barangnya tidak dapat di-void langsung. Silakan lakukan penyesuaian stok dan void tagihan terkait.",
      409
    );
  }

  const updated = await prisma.purchaseOrder.update({
    where: { id: po.id },
    data: { status: "VOID", notes: po.notes ? `${po.notes}\n[VOID] ${reason}` : `[VOID] ${reason}` },
  });

  await writeAuditLog(prisma, {
    businessId: ctx.business.id,
    userId: ctx.user.id,
    action: "PO_VOIDED",
    entityType: "PurchaseOrder",
    entityId: po.id,
    after: { status: "VOID", reason },
  });

  return updated;
}
