import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { toMoneyString } from "@/server/lib/money";
import { productSchema } from "@/shared/schemas/master";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "products:read");
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim();
    const type = url.searchParams.get("type")?.trim();

    const products = await prisma.product.findMany({
      where: {
        businessId: ctx.business.id,
        isActive: true,
        ...(type && ["SERVICE", "GOODS"].includes(type)
          ? { type: type as "SERVICE" | "GOODS" }
          : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { sku: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        defaultTaxRate: { select: { id: true, name: true, rate: true, taxType: true } },
      },
      orderBy: { name: "asc" },
    });

    return okResponse(products);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "products:write");
    const body = await req.json();
    const input = productSchema.parse(body);

    const created = await prisma.product.create({
      data: {
        businessId: ctx.business.id,
        type: input.type,
        sku: input.sku || null,
        name: input.name,
        description: input.description || null,
        unit: input.unit,
        sellPrice: toMoneyString(input.sellPrice),
        buyPrice: toMoneyString(input.buyPrice),
        trackInventory: input.type === "GOODS" ? input.trackInventory : false,
        defaultTaxRateId: input.defaultTaxRateId || null,
        isActive: true,
      },
      include: {
        defaultTaxRate: { select: { id: true, name: true, rate: true, taxType: true } },
      },
    });

    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
