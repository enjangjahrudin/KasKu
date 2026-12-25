import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { ProductsClient } from "./ProductsClient";

export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const { business } = await requireBusinessContext();
  const [products, taxRates] = await Promise.all([
    prisma.product.findMany({
      where: { businessId: business.id, isActive: true },
      include: { defaultTaxRate: { select: { id: true, name: true, rate: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.taxRate.findMany({
      where: { businessId: business.id, isActive: true },
      select: { id: true, name: true, rate: true, taxType: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <ProductsClient
      initialProducts={products.map((p) => ({
        ...p,
        sellPrice: p.sellPrice.toString(),
        buyPrice: p.buyPrice.toString(),
        defaultTaxRate: p.defaultTaxRate
          ? { ...p.defaultTaxRate, rate: p.defaultTaxRate.rate.toString() }
          : null,
      }))}
      taxRates={taxRates.map((t) => ({ ...t, rate: t.rate.toString() }))}
    />
  );
}
