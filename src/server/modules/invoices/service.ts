import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { DbClient } from "../../db";
import { prisma } from "../../db";
import { writeAuditLog } from "../../lib/audit";
import type { BusinessContext } from "../../lib/auth";
import { formatDateID, parseDateOnly } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import {
  addMoney,
  calculateInvoiceTotals,
  dec,
  formatIDR,
  round2,
  toMoneyString,
} from "../../lib/money";
import { generateDocumentNumber } from "../../lib/numbering";
import type { CreateInvoiceInput } from "@/shared/schemas/invoices";
import { normalizeIndoPhone } from "@/shared/schemas/master";
import { postJournalEntry, voidJournalEntry } from "../accounting/engine";
import { convertToBaseCurrency } from "../currency/service";
import { ensureInventoryAccounts } from "../inventory/service";
import { dispatchBusinessWebhook } from "../webhooks/dispatcher";

function createPublicToken(): string {
  return crypto.randomBytes(24).toString("hex");
}

export interface InvoiceJournalBuildInput {
  arAccountId: string;
  salesDefaultAccountId: string;
  discountAccountId: string;
  totalAmount: string;
  discountAmount: string;
  shippingAmount: string;
  contactId: string;
  invoiceNo: string;
  items: Array<{
    itemName: string;
    quantity: string;
    unitPrice: string;
    incomeAccountId?: string | null;
    taxAmount: string;
    taxSalesAccountId?: string | null;
  }>;
}

/**
 * Pure helper untuk membangun baris jurnal terbit invoice agar mudah diuji unit test.
 */
export function buildInvoiceIssueJournalLines(input: InvoiceJournalBuildInput) {
  const lines: Array<{
    accountId: string;
    contactId?: string | null;
    debit?: string;
    credit?: string;
    description?: string;
  }> = [];

  const totalDec = dec(input.totalAmount);
  const discountDec = dec(input.discountAmount);
  const shippingDec = dec(input.shippingAmount);

  if (totalDec.greaterThan(0)) {
    lines.push({
      accountId: input.arAccountId,
      contactId: input.contactId,
      debit: toMoneyString(totalDec),
      description: `Piutang ${input.invoiceNo}`,
    });
  }

  if (discountDec.greaterThan(0)) {
    lines.push({
      accountId: input.discountAccountId,
      contactId: input.contactId,
      debit: toMoneyString(discountDec),
      description: `Diskon ${input.invoiceNo}`,
    });
  }

  // Kelompokkan kredit pendapatan berdasarkan akun pendapatan item
  const revenueByAccount = new Map<string, ReturnType<typeof dec>>();
  for (const item of input.items) {
    const gross = round2(dec(item.quantity).times(dec(item.unitPrice)));
    if (gross.isZero()) continue;
    const accId = item.incomeAccountId || input.salesDefaultAccountId;
    const prev = revenueByAccount.get(accId) ?? dec(0);
    revenueByAccount.set(accId, addMoney(prev, gross));
  }

  if (shippingDec.greaterThan(0)) {
    const prev = revenueByAccount.get(input.salesDefaultAccountId) ?? dec(0);
    revenueByAccount.set(
      input.salesDefaultAccountId,
      addMoney(prev, shippingDec)
    );
  }

  for (const [accountId, amount] of revenueByAccount.entries()) {
    if (amount.greaterThan(0)) {
      lines.push({
        accountId,
        contactId: input.contactId,
        credit: toMoneyString(amount),
        description: `Pendapatan ${input.invoiceNo}`,
      });
    }
  }

  // Kelompokkan kredit pajak keluaran (ADDITIVE) berdasarkan salesAccountId
  const taxByAccount = new Map<string, ReturnType<typeof dec>>();
  for (const item of input.items) {
    const taxDec = dec(item.taxAmount);
    if (taxDec.greaterThan(0) && item.taxSalesAccountId) {
      const prev = taxByAccount.get(item.taxSalesAccountId) ?? dec(0);
      taxByAccount.set(item.taxSalesAccountId, addMoney(prev, taxDec));
    }
  }

  for (const [accountId, amount] of taxByAccount.entries()) {
    if (amount.greaterThan(0)) {
      lines.push({
        accountId,
        contactId: input.contactId,
        credit: toMoneyString(amount),
        description: `Pajak keluaran ${input.invoiceNo}`,
      });
    }
  }

  return lines;
}

async function resolveItemsAndTotals(
  tx: DbClient,
  businessId: string,
  input: CreateInvoiceInput
) {
  const taxRateIds = [
    ...new Set(input.items.map((i) => i.taxRateId).filter(Boolean) as string[]),
  ];
  const taxRates = taxRateIds.length
    ? await tx.taxRate.findMany({
        where: { id: { in: taxRateIds }, businessId, isActive: true },
      })
    : [];
  const taxMap = new Map(taxRates.map((t) => [t.id, t]));

  const calcInput = input.items.map((item) => {
    const tax = item.taxRateId ? taxMap.get(item.taxRateId) : undefined;
    if (item.taxRateId && !tax) {
      throw new AppError("NOT_FOUND", "Tarif pajak item tidak ditemukan.", 404);
    }
    return {
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountAmount: item.discountAmount,
      taxRatePercent: tax ? tax.rate.toString() : "0",
      taxType: tax?.taxType ?? "ADDITIVE",
    };
  });

  const totals = calculateInvoiceTotals(calcInput, {
    discountType: input.discountType ?? null,
    discountValue: input.discountValue,
    shippingAmount: input.shippingAmount,
  });

  const itemCreates = input.items.map((item, idx) => {
    const lineCalc = totals.lines[idx];
    const tax = item.taxRateId ? taxMap.get(item.taxRateId) : undefined;
    const taxAmt =
      tax?.taxType === "WITHHOLDING"
        ? lineCalc.withholdingTaxAmount
        : lineCalc.additiveTaxAmount;

    return {
      productId: item.productId || null,
      sortOrder: idx,
      itemName: item.itemName,
      description: item.description || null,
      quantity: dec(item.quantity).toFixed(4),
      unit: item.unit || "pcs",
      unitPrice: toMoneyString(item.unitPrice),
      discountAmount: toMoneyString(lineCalc.discountAmount),
      taxRateId: item.taxRateId || null,
      taxAmount: toMoneyString(taxAmt),
      lineTotal: toMoneyString(lineCalc.lineTotal),
      incomeAccountId: item.incomeAccountId || null,
    };
  });

  return { totals, itemCreates };
}

async function issueInvoiceInTx(
  tx: DbClient,
  ctx: BusinessContext,
  invoiceId: string
) {
  const businessId = ctx.business.id;
  const invoice = await tx.invoice.findFirst({
    where: { id: invoiceId, businessId },
    include: {
      items: {
        include: {
          product: true,
          taxRate: {
            select: { id: true, taxType: true, salesAccountId: true },
          },
        },
        orderBy: { sortOrder: "asc" },
      },
    },
  });

  if (!invoice) {
    throw new AppError("NOT_FOUND", "Dokumen invoice tidak ditemukan.", 404);
  }
  if (invoice.status !== "DRAFT") {
    throw new AppError(
      "INVALID_STATUS",
      "Hanya dokumen berstatus DRAFT yang dapat diterbitkan.",
      409
    );
  }

  // Quotation tidak membentuk jurnal akuntansi
  if (invoice.docType === "QUOTATION") {
    const updatedQtn = await tx.invoice.update({
      where: { id: invoice.id },
      data: { status: "SENT", sentAt: new Date() },
      include: { contact: true, items: true },
    });
    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "QUOTATION_SENT",
      entityType: "Invoice",
      entityId: invoice.id,
      after: { invoiceNo: invoice.invoiceNo, status: "SENT" },
    });
    return updatedQtn;
  }

  const systemAccounts = await tx.account.findMany({
    where: {
      businessId,
      systemKey: { in: ["AR_DEFAULT", "SALES_DEFAULT", "DISCOUNT_SALES"] },
    },
  });
  const accMap = new Map(systemAccounts.map((a) => [a.systemKey!, a.id]));
  const arAccountId = accMap.get("AR_DEFAULT");
  const salesDefaultAccountId = accMap.get("SALES_DEFAULT");
  const discountAccountId = accMap.get("DISCOUNT_SALES");

  if (!arAccountId || !salesDefaultAccountId || !discountAccountId) {
    throw new AppError(
      "MISSING_SYSTEM_ACCOUNT",
      "Akun sistem (Piutang / Pendapatan / Diskon) belum lengkap.",
      500
    );
  }

  let journalEntryId: string | null = null;
  if (dec(invoice.totalAmount).greaterThan(0)) {
    const fx = invoice.exchangeRate?.toString() || "1.000000";
    const conv = (v: string) => convertToBaseCurrency(v, fx);

    const lines = buildInvoiceIssueJournalLines({
      arAccountId,
      salesDefaultAccountId,
      discountAccountId,
      totalAmount: conv(invoice.totalAmount.toString()),
      discountAmount: conv(invoice.discountAmount.toString()),
      shippingAmount: conv(invoice.shippingAmount.toString()),
      contactId: invoice.contactId,
      invoiceNo: invoice.invoiceNo,
      items: invoice.items.map((it) => ({
        itemName: it.itemName,
        quantity: it.quantity.toString(),
        unitPrice: conv(it.unitPrice.toString()),
        incomeAccountId: it.incomeAccountId,
        taxAmount:
          it.taxRate?.taxType === "ADDITIVE" ? conv(it.taxAmount.toString()) : "0.00",
        taxSalesAccountId:
          it.taxRate?.taxType === "ADDITIVE"
            ? it.taxRate.salesAccountId
            : null,
      })),
    });

    const entry = await postJournalEntry(tx, {
      businessId,
      entryDate: invoice.issueDate,
      referenceType: "INVOICE",
      referenceId: invoice.id,
      memo: `Terbit ${invoice.invoiceNo}`,
      costCenterId: invoice.costCenterId,
      createdBy: ctx.user.id,
      lines,
    });
    journalEntryId = entry.id;
  }

  // Potong stok otomatis & catat jurnal HPP untuk item GOODS yang dilacak
  const trackedItems = invoice.items.filter(
    (it) => it.product && it.product.type === "GOODS" && it.product.trackInventory
  );
  if (trackedItems.length > 0) {
    const { inventoryAcc, cogsAcc } = await ensureInventoryAccounts(tx, businessId);
    let totalCogs = dec(0);
    const pendingMoves: Array<{
      productId: string;
      qty: ReturnType<typeof dec>;
      unitCost: string;
      totalCost: string;
      balanceAfter: string;
    }> = [];

    for (const it of trackedItems) {
      const prod = it.product!;
      const qtyDec = dec(it.quantity.toString());
      const unitCostDec = dec(prod.buyPrice.toString());
      const lineCost = round2(qtyDec.times(unitCostDec));
      const newStock = dec(prod.currentStock.toString()).minus(qtyDec);

      await tx.product.update({
        where: { id: prod.id },
        data: { currentStock: newStock.toFixed(4) },
      });

      totalCogs = addMoney(totalCogs, lineCost);
      pendingMoves.push({
        productId: prod.id,
        qty: qtyDec,
        unitCost: toMoneyString(unitCostDec),
        totalCost: toMoneyString(lineCost),
        balanceAfter: newStock.toFixed(4),
      });
    }

    let cogsJournalId: string | null = null;
    if (totalCogs.greaterThan(0)) {
      const cogsStr = toMoneyString(totalCogs);
      const cogsEntry = await postJournalEntry(tx, {
        businessId,
        entryDate: invoice.issueDate,
        referenceType: "INVOICE",
        referenceId: invoice.id,
        memo: `HPP penjualan ${invoice.invoiceNo}`,
        costCenterId: invoice.costCenterId,
        createdBy: ctx.user.id,
        lines: [
          {
            accountId: cogsAcc.id,
            debit: cogsStr,
            description: `HPP ${invoice.invoiceNo}`,
          },
          {
            accountId: inventoryAcc.id,
            credit: cogsStr,
            description: `Pengurangan persediaan ${invoice.invoiceNo}`,
          },
        ],
      });
      cogsJournalId = cogsEntry.id;
    }

    for (const mv of pendingMoves) {
      await tx.stockMovement.create({
        data: {
          businessId,
          productId: mv.productId,
          movementDate: invoice.issueDate,
          type: "OUT_SALE",
          quantityDelta: mv.qty.negated().toFixed(4),
          unitCost: mv.unitCost,
          totalCost: mv.totalCost,
          balanceAfter: mv.balanceAfter,
          referenceType: "INVOICE",
          referenceId: invoice.id,
          notes: `Terjual pada ${invoice.invoiceNo}`,
          journalEntryId: cogsJournalId,
          createdBy: ctx.user.id,
        },
      });
    }
  }

  const updated = await tx.invoice.update({
    where: { id: invoice.id },
    data: {
      status: "SENT",
      sentAt: new Date(),
      journalEntryId,
    },
    include: { contact: true, items: { include: { taxRate: true } } },
  });

  await writeAuditLog(tx, {
    businessId,
    userId: ctx.user.id,
    action: "INVOICE_ISSUED",
    entityType: "Invoice",
    entityId: invoice.id,
    before: { status: "DRAFT" },
    after: {
      status: "SENT",
      invoiceNo: invoice.invoiceNo,
      totalAmount: invoice.totalAmount.toString(),
      journalEntryId,
    },
  });

  return updated;
}

export async function createInvoice(
  ctx: BusinessContext,
  input: CreateInvoiceInput
) {
  const businessId = ctx.business.id;
  const issueDate = parseDateOnly(input.issueDate);
  const dueDate = parseDateOnly(input.dueDate);

  return prisma.$transaction(async (tx) => {
    const contact = await tx.contact.findFirst({
      where: { id: input.contactId, businessId, isActive: true },
    });
    if (!contact) {
      throw new AppError("NOT_FOUND", "Pelanggan tidak ditemukan.", 404);
    }

    if (input.costCenterId) {
      const cc = await tx.costCenter.findFirst({
        where: { id: input.costCenterId, businessId },
        select: { id: true },
      });
      if (!cc) {
        throw new AppError("NOT_FOUND", "Proyek/Cost center tidak ditemukan.", 404);
      }
    }

    const { totals, itemCreates } = await resolveItemsAndTotals(
      tx,
      businessId,
      input
    );

    const settings = (ctx.business.settingsJson ?? {}) as Record<string, unknown>;
    const patternKey =
      input.docType === "QUOTATION"
        ? "quotationNumberPattern"
        : "invoiceNumberPattern";
    const customPattern =
      typeof settings[patternKey] === "string"
        ? (settings[patternKey] as string)
        : undefined;

    const invoiceNo = await generateDocumentNumber(
      tx,
      businessId,
      input.docType,
      issueDate,
      customPattern
    );

    const totalStr = toMoneyString(totals.totalAmount);
    const created = await tx.invoice.create({
      data: {
        businessId,
        docType: input.docType,
        invoiceNo,
        contactId: contact.id,
        costCenterId: input.costCenterId || null,
        issueDate,
        dueDate,
        status: "DRAFT",
        currency: input.currency || ctx.business.currency,
        exchangeRate: input.exchangeRate || "1.000000",
        subtotal: toMoneyString(totals.subtotal),
        discountType: input.discountType ?? null,
        discountValue: toMoneyString(input.discountValue),
        discountAmount: toMoneyString(totals.discountAmount),
        taxAmount: toMoneyString(totals.taxAmount),
        withholdingAmount: toMoneyString(totals.withholdingAmount),
        shippingAmount: toMoneyString(totals.shippingAmount),
        totalAmount: totalStr,
        paidAmount: "0.00",
        balanceDue: totalStr,
        publicToken: createPublicToken(),
        notes: input.notes || null,
        terms: input.terms || null,
        createdBy: ctx.user.id,
        items: {
          create: itemCreates as Prisma.InvoiceItemCreateWithoutInvoiceInput[],
        },
      },
      include: { contact: true, items: { include: { taxRate: true } } },
    });

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: input.docType === "QUOTATION" ? "QUOTATION_CREATED" : "INVOICE_CREATED",
      entityType: "Invoice",
      entityId: created.id,
      after: { invoiceNo, totalAmount: totalStr, status: "DRAFT" },
    });

    if (input.issueImmediately) {
      return issueInvoiceInTx(tx, ctx, created.id);
    }

    return created;
  });
}

export async function updateDraftInvoice(
  ctx: BusinessContext,
  id: string,
  input: CreateInvoiceInput
) {
  const businessId = ctx.business.id;
  const issueDate = parseDateOnly(input.issueDate);
  const dueDate = parseDateOnly(input.dueDate);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.invoice.findFirst({
      where: { id, businessId },
    });
    if (!existing) {
      throw new AppError("NOT_FOUND", "Invoice tidak ditemukan.", 404);
    }
    if (existing.status !== "DRAFT") {
      throw new AppError(
        "INVALID_STATUS",
        "Hanya dokumen DRAFT yang dapat diubah. Gunakan fitur Void untuk dokumen terbit.",
        409
      );
    }

    const { totals, itemCreates } = await resolveItemsAndTotals(
      tx,
      businessId,
      input
    );

    await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });

    const totalStr = toMoneyString(totals.totalAmount);
    const updated = await tx.invoice.update({
      where: { id: existing.id },
      data: {
        contactId: input.contactId,
        costCenterId: input.costCenterId || null,
        issueDate,
        dueDate,
        subtotal: toMoneyString(totals.subtotal),
        discountType: input.discountType ?? null,
        discountValue: toMoneyString(input.discountValue),
        discountAmount: toMoneyString(totals.discountAmount),
        taxAmount: toMoneyString(totals.taxAmount),
        withholdingAmount: toMoneyString(totals.withholdingAmount),
        shippingAmount: toMoneyString(totals.shippingAmount),
        totalAmount: totalStr,
        balanceDue: totalStr,
        notes: input.notes || null,
        terms: input.terms || null,
        items: {
          create: itemCreates as Prisma.InvoiceItemCreateWithoutInvoiceInput[],
        },
      },
      include: { contact: true, items: { include: { taxRate: true } } },
    });

    if (input.issueImmediately) {
      return issueInvoiceInTx(tx, ctx, updated.id);
    }

    return updated;
  });
}

export async function issueInvoice(ctx: BusinessContext, id: string) {
  const updated = await prisma.$transaction((tx) => issueInvoiceInTx(tx, ctx, id));
  if (updated.docType === "INVOICE") {
    void dispatchBusinessWebhook(ctx.business.id, "invoice.issued", {
      invoiceId: updated.id,
      invoiceNo: updated.invoiceNo,
      totalAmount: updated.totalAmount.toString(),
      currency: updated.currency,
    });
  }
  return updated;
}

export async function convertQuotationToInvoice(
  ctx: BusinessContext,
  quotationId: string
) {
  const businessId = ctx.business.id;
  return prisma.$transaction(async (tx) => {
    const qtn = await tx.invoice.findFirst({
      where: { id: quotationId, businessId, docType: "QUOTATION" },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });
    if (!qtn) {
      throw new AppError("NOT_FOUND", "Penawaran (Quotation) tidak ditemukan.", 404);
    }
    if (qtn.status === "VOID") {
      throw new AppError(
        "INVALID_STATUS",
        "Penawaran yang sudah dibatalkan tidak dapat dikonversi.",
        409
      );
    }

    const today = new Date();
    const issueDate = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
    );
    const dueDate = new Date(issueDate.getTime() + 14 * 24 * 60 * 60 * 1000);
    const invoiceNo = await generateDocumentNumber(
      tx,
      businessId,
      "INVOICE",
      issueDate
    );

    const invoice = await tx.invoice.create({
      data: {
        businessId,
        docType: "INVOICE",
        invoiceNo,
        contactId: qtn.contactId,
        costCenterId: qtn.costCenterId,
        sourceQuotationId: qtn.id,
        issueDate,
        dueDate,
        status: "DRAFT",
        currency: qtn.currency,
        subtotal: qtn.subtotal,
        discountType: qtn.discountType,
        discountValue: qtn.discountValue,
        discountAmount: qtn.discountAmount,
        taxAmount: qtn.taxAmount,
        withholdingAmount: qtn.withholdingAmount,
        shippingAmount: qtn.shippingAmount,
        totalAmount: qtn.totalAmount,
        paidAmount: "0.00",
        balanceDue: qtn.totalAmount,
        publicToken: createPublicToken(),
        notes: qtn.notes,
        terms: qtn.terms,
        createdBy: ctx.user.id,
        items: {
          create: qtn.items.map((it) => ({
            productId: it.productId,
            sortOrder: it.sortOrder,
            itemName: it.itemName,
            description: it.description,
            quantity: it.quantity,
            unit: it.unit,
            unitPrice: it.unitPrice,
            discountAmount: it.discountAmount,
            taxRateId: it.taxRateId,
            taxAmount: it.taxAmount,
            lineTotal: it.lineTotal,
            incomeAccountId: it.incomeAccountId,
          })),
        },
      },
      include: { contact: true, items: true },
    });

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "QUOTATION_CONVERTED",
      entityType: "Invoice",
      entityId: invoice.id,
      after: { sourceQuotationId: qtn.id, invoiceNo },
    });

    return invoice;
  });
}

export async function voidInvoice(
  ctx: BusinessContext,
  id: string,
  reason: string
) {
  const businessId = ctx.business.id;
  return prisma.$transaction(async (tx) => {
    const existing = await tx.invoice.findFirst({
      where: { id, businessId },
      include: {
        paymentAllocations: {
          include: { payment: { select: { status: true } } },
        },
      },
    });

    if (!existing) {
      throw new AppError("NOT_FOUND", "Invoice tidak ditemukan.", 404);
    }
    if (existing.status === "VOID") {
      throw new AppError("ALREADY_VOID", "Invoice ini sudah dibatalkan.", 409);
    }

    const hasActivePayments = existing.paymentAllocations.some(
      (a) => a.payment.status === "POSTED"
    );
    if (hasActivePayments) {
      throw new AppError(
        "HAS_ACTIVE_PAYMENTS",
        "Batalkan (void) seluruh pembayaran yang terkait invoice ini terlebih dahulu.",
        409
      );
    }

    if (existing.journalEntryId) {
      await voidJournalEntry(tx, {
        businessId,
        journalEntryId: existing.journalEntryId,
        userId: ctx.user.id,
        reason,
      });
    }

    // Pulihkan stok & balik jurnal HPP bila invoice pernah memotong persediaan
    const saleMovements = await tx.stockMovement.findMany({
      where: {
        businessId,
        referenceType: "INVOICE",
        referenceId: existing.id,
        type: "OUT_SALE",
      },
      include: { product: true },
    });
    const reversedJournalIds = new Set<string>();
    for (const mv of saleMovements) {
      const restoreQty = dec(mv.quantityDelta.toString()).abs();
      const newStock = dec(mv.product.currentStock.toString()).plus(restoreQty);
      await tx.product.update({
        where: { id: mv.productId },
        data: { currentStock: newStock.toFixed(4) },
      });
      if (mv.journalEntryId && !reversedJournalIds.has(mv.journalEntryId)) {
        await voidJournalEntry(tx, {
          businessId,
          journalEntryId: mv.journalEntryId,
          userId: ctx.user.id,
          reason: `Pembalik HPP VOID ${existing.invoiceNo}: ${reason}`,
        });
        reversedJournalIds.add(mv.journalEntryId);
      }
      await tx.stockMovement.create({
        data: {
          businessId,
          productId: mv.productId,
          movementDate: new Date(),
          type: "VOID_REVERSAL",
          quantityDelta: restoreQty.toFixed(4),
          unitCost: toMoneyString(mv.unitCost.toString()),
          totalCost: toMoneyString(mv.totalCost.toString()),
          balanceAfter: newStock.toFixed(4),
          referenceType: "INVOICE",
          referenceId: existing.id,
          notes: `Stok kembali dari VOID ${existing.invoiceNo}`,
          createdBy: ctx.user.id,
        },
      });
    }

    const updated = await tx.invoice.update({
      where: { id: existing.id },
      data: {
        status: "VOID",
        voidedAt: new Date(),
        voidReason: reason,
      },
    });

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "INVOICE_VOIDED",
      entityType: "Invoice",
      entityId: existing.id,
      before: { status: existing.status },
      after: { status: "VOID", reason },
    });

    return updated;
  });
}

export function buildWhatsAppShareUrl(params: {
  phone?: string | null;
  businessName: string;
  docType: "INVOICE" | "QUOTATION";
  invoiceNo: string;
  totalAmount: string;
  balanceDue: string;
  dueDate: Date | string;
  publicUrl: string;
  isReminder?: boolean;
}): string {
  const docLabel = params.docType === "QUOTATION" ? "Penawaran" : "Invoice";
  const normalizedPhone = normalizeIndoPhone(params.phone);
  const text = params.isReminder
    ? `Halo, ini pengingat tagihan ${docLabel} *${params.invoiceNo}* dari *${params.businessName}*.\n\nSisa tagihan: *${formatIDR(params.balanceDue)}*\nJatuh tempo: *${formatDateID(params.dueDate)}*\n\nLihat rincian & info pembayaran:\n${params.publicUrl}\n\nTerima kasih.`
    : `Halo, berikut ${docLabel} *${params.invoiceNo}* dari *${params.businessName}*.\n\nTotal: *${formatIDR(params.totalAmount)}*\nJatuh tempo: *${formatDateID(params.dueDate)}*\n\nLihat rincian & unduh PDF di sini:\n${params.publicUrl}\n\nTerima kasih.`;

  const base = normalizedPhone ? `https://wa.me/${normalizedPhone}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}
