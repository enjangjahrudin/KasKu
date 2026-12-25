import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { PurchasesClient } from "./PurchasesClient";

export const dynamic = "force-dynamic";

export default async function PurchasesPage() {
  const { business } = await requireBusinessContext();
  const [pos, suppliers, products, taxes] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where: { businessId: business.id },
      include: {
        contact: { select: { name: true, companyName: true } },
        _count: { select: { items: true } },
      },
      orderBy: [{ orderDate: "desc" }, { createdAt: "desc" }],
    }),
    prisma.contact.findMany({
      where: { businessId: business.id, isActive: true, type: { in: ["SUPPLIER", "BOTH"] } },
      select: { id: true, name: true, companyName: true },
      orderBy: { name: "asc" },
    }),
    prisma.product.findMany({
      where: { businessId: business.id, isActive: true },
      select: { id: true, name: true, unit: true, buyPrice: true },
      orderBy: { name: "asc" },
    }),
    prisma.taxRate.findMany({
      where: { businessId: business.id, isActive: true, taxType: "ADDITIVE" },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <PurchasesClient
      initialPos={pos.map((p) => ({
        id: p.id,
        poNo: p.poNo,
        orderDate: p.orderDate.toISOString().slice(0, 10),
        expectedDate: p.expectedDate ? p.expectedDate.toISOString().slice(0, 10) : null,
        status: p.status,
        totalAmount: p.totalAmount.toString(),
        contact: p.contact,
        itemCount: p._count.items,
      }))}
      suppliers={suppliers}
      products={products.map((p) => ({ ...p, buyPrice: p.buyPrice.toString() }))}
      taxes={taxes}
    />
  );
}
