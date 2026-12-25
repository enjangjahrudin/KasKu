import type { DbClient } from "../../db";
import { prisma } from "../../db";
import { writeAuditLog } from "../../lib/audit";
import type { BusinessContext } from "../../lib/auth";
import { parseDateOnly } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { dec, mulMoney, round2, toMoneyString } from "../../lib/money";
import type { StockAdjustmentInput } from "@/shared/schemas/phase2b";
import { postJournalEntry } from "../accounting/engine";

/**
 * Pure helper untuk menghitung HPP rata-rata tertimbang (Weighted Average Cost).
 */
export function computeWeightedAverageCost(params: {
  currentStock: string | number;
  currentAvgCost: string | number;
  qtyIn: string | number;
  unitCostIn: string | number;
}): string {
  const stock = dec(params.currentStock);
  const avgCost = dec(params.currentAvgCost);
  const qtyIn = dec(params.qtyIn);
  const unitCostIn = dec(params.unitCostIn);

  if (qtyIn.lessThanOrEqualTo(0)) {
    return toMoneyString(avgCost);
  }
  if (stock.lessThanOrEqualTo(0)) {
    return toMoneyString(unitCostIn);
  }

  const totalValue = stock.times(avgCost).plus(qtyIn.times(unitCostIn));
  const totalQty = stock.plus(qtyIn);
  return toMoneyString(round2(totalValue.dividedBy(totalQty)));
}

/**
 * Memastikan akun Persediaan (1301) dan HPP (5101) selalu tersedia
 * meskipun bisnis dibuat dengan preset non-TRADING (mis. SERVICE/MICRO).
 */
export async function ensureInventoryAccounts(tx: DbClient, businessId: string) {
  let inventoryAcc = await tx.account.findFirst({
    where: { businessId, systemKey: "INVENTORY_DEFAULT" },
  });
  if (!inventoryAcc) {
    inventoryAcc = await tx.account.findFirst({
      where: { businessId, code: "1301" },
    });
  }
  if (!inventoryAcc) {
    inventoryAcc = await tx.account.create({
      data: {
        businessId,
        code: "1301",
        name: "Persediaan Barang Dagang",
        category: "ASSET",
        subCategory: "INVENTORY",
        normalBalance: "DEBIT",
        isSystem: true,
        systemKey: "INVENTORY_DEFAULT",
        isActive: true,
      },
    });
  }

  let cogsAcc = await tx.account.findFirst({
    where: { businessId, systemKey: "COGS_DEFAULT" },
  });
  if (!cogsAcc) {
    cogsAcc = await tx.account.findFirst({
      where: { businessId, code: "5101" },
    });
  }
  if (!cogsAcc) {
    cogsAcc = await tx.account.create({
      data: {
        businessId,
        code: "5101",
        name: "HPP / Beban Pokok",
        category: "COGS",
        subCategory: "COGS",
        normalBalance: "DEBIT",
        isSystem: true,
        systemKey: "COGS_DEFAULT",
        isActive: true,
      },
    });
  }

  return { inventoryAcc, cogsAcc };
}

export async function adjustProductStock(
  ctx: BusinessContext,
  input: StockAdjustmentInput
) {
  const businessId = ctx.business.id;
  const movementDate = parseDateOnly(input.movementDate);
  const qtyDec = dec(input.quantity);

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findFirst({
      where: { id: input.productId, businessId, isActive: true },
    });
    if (!product) {
      throw new AppError("NOT_FOUND", "Produk tidak ditemukan.", 404);
    }
    if (product.type !== "GOODS") {
      throw new AppError(
        "INVALID_PRODUCT_TYPE",
        "Penyesuaian stok hanya berlaku untuk item bertipe Barang (GOODS).",
        400
      );
    }

    const { inventoryAcc, cogsAcc } = await ensureInventoryAccounts(tx, businessId);
    const currentStock = dec(product.currentStock.toString());
    const currentAvgCost = dec(product.buyPrice.toString());

    const isIn = input.type === "ADJUSTMENT_IN";
    const effectiveUnitCost = isIn
      ? dec(input.unitCost).greaterThan(0)
        ? dec(input.unitCost)
        : currentAvgCost
      : currentAvgCost;

    const delta = isIn ? qtyDec : qtyDec.negated();
    const balanceAfter = currentStock.plus(delta);
    const totalCostDec = mulMoney(qtyDec, effectiveUnitCost);
    const newBuyPrice = isIn
      ? computeWeightedAverageCost({
          currentStock: currentStock.toString(),
          currentAvgCost: currentAvgCost.toString(),
          qtyIn: qtyDec.toString(),
          unitCostIn: effectiveUnitCost.toString(),
        })
      : toMoneyString(currentAvgCost);

    let journalEntryId: string | null = null;
    if (totalCostDec.greaterThan(0)) {
      const totalCostStr = toMoneyString(totalCostDec);
      if (isIn) {
        const openingEq = await tx.account.findFirst({
          where: { businessId, systemKey: "EQUITY_OPENING" },
        });
        if (!openingEq) {
          throw new AppError("MISSING_SYSTEM_ACCOUNT", "Akun Ekuitas Saldo Awal tidak ditemukan.", 500);
        }
        const entry = await postJournalEntry(tx, {
          businessId,
          entryDate: movementDate,
          referenceType: "MANUAL",
          memo: `Penyesuaian stok masuk ${product.name}: ${input.notes}`,
          createdBy: ctx.user.id,
          lines: [
            {
              accountId: inventoryAcc.id,
              debit: totalCostStr,
              description: `Stok masuk ${product.name} (+${qtyDec.toString()} ${product.unit})`,
            },
            {
              accountId: openingEq.id,
              credit: totalCostStr,
              description: input.notes,
            },
          ],
        });
        journalEntryId = entry.id;
      } else {
        const entry = await postJournalEntry(tx, {
          businessId,
          entryDate: movementDate,
          referenceType: "MANUAL",
          memo: `Penyesuaian stok keluar ${product.name}: ${input.notes}`,
          createdBy: ctx.user.id,
          lines: [
            {
              accountId: cogsAcc.id,
              debit: totalCostStr,
              description: input.notes,
            },
            {
              accountId: inventoryAcc.id,
              credit: totalCostStr,
              description: `Stok keluar ${product.name} (-${qtyDec.toString()} ${product.unit})`,
            },
          ],
        });
        journalEntryId = entry.id;
      }
    }

    await tx.product.update({
      where: { id: product.id },
      data: {
        trackInventory: true,
        currentStock: balanceAfter.toFixed(4),
        buyPrice: newBuyPrice,
      },
    });

    const movement = await tx.stockMovement.create({
      data: {
        businessId,
        productId: product.id,
        movementDate,
        type: input.type,
        quantityDelta: delta.toFixed(4),
        unitCost: toMoneyString(effectiveUnitCost),
        totalCost: toMoneyString(totalCostDec),
        balanceAfter: balanceAfter.toFixed(4),
        referenceType: "ADJUSTMENT",
        notes: input.notes,
        journalEntryId,
        createdBy: ctx.user.id,
      },
      include: {
        product: { select: { name: true, sku: true, unit: true } },
      },
    });

    await writeAuditLog(tx, {
      businessId,
      userId: ctx.user.id,
      action: "STOCK_ADJUSTED",
      entityType: "Product",
      entityId: product.id,
      before: { currentStock: currentStock.toFixed(4), buyPrice: toMoneyString(currentAvgCost) },
      after: { currentStock: balanceAfter.toFixed(4), buyPrice: newBuyPrice, delta: delta.toFixed(4) },
    });

    return movement;
  });
}
