import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { InventoryClient } from "./InventoryClient";

export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  const { business } = await requireBusinessContext();
  const [products, movements] = await Promise.all([
    prisma.product.findMany({
      where: { businessId: business.id, isActive: true, type: "GOODS" },
      orderBy: { name: "asc" },
    }),
    prisma.stockMovement.findMany({
      where: { businessId: business.id },
      include: { product: { select: { name: true, sku: true, unit: true } } },
      orderBy: [{ movementDate: "desc" }, { createdAt: "desc" }],
      take: 100,
    }),
  ]);

  return (
    <InventoryClient
      initialProducts={products.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        unit: p.unit,
        buyPrice: p.buyPrice.toString(),
        currentStock: p.currentStock.toString(),
        minStock: p.minStock ? p.minStock.toString() : null,
        trackInventory: p.trackInventory,
      }))}
      initialMovements={movements.map((m) => ({
        id: m.id,
        movementDate: m.movementDate.toISOString().slice(0, 10),
        type: m.type,
        quantityDelta: m.quantityDelta.toString(),
        unitCost: m.unitCost.toString(),
        totalCost: m.totalCost.toString(),
        balanceAfter: m.balanceAfter.toString(),
        referenceType: m.referenceType,
        notes: m.notes,
        product: m.product,
      }))}
    />
  );
}
