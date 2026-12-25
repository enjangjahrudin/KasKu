import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { toMoneyString } from "@/server/lib/money";
import { productSchema } from "@/shared/schemas/master";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "products:read");
    const product = await prisma.product.findFirst({
      where: { id, businessId: ctx.business.id },
      include: { defaultTaxRate: true },
    });
    if (!product) throw new AppError("NOT_FOUND", "Produk tidak ditemukan.", 404);
    return okResponse(product);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "products:write");
    const existing = await prisma.product.findFirst({
      where: { id, businessId: ctx.business.id },
    });
    if (!existing) throw new AppError("NOT_FOUND", "Produk tidak ditemukan.", 404);

    const body = await req.json();
    const input = productSchema.parse(body);

    const updated = await prisma.product.update({
      where: { id: existing.id },
      data: {
        type: input.type,
        sku: input.sku || null,
        name: input.name,
        description: input.description || null,
        unit: input.unit,
        sellPrice: toMoneyString(input.sellPrice),
        buyPrice: toMoneyString(input.buyPrice),
        trackInventory: input.type === "GOODS" ? input.trackInventory : false,
        defaultTaxRateId: input.defaultTaxRateId || null,
      },
      include: {
        defaultTaxRate: { select: { id: true, name: true, rate: true, taxType: true } },
      },
    });
    return okResponse(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "products:write");
    const existing = await prisma.product.findFirst({
      where: { id, businessId: ctx.business.id },
    });
    if (!existing) throw new AppError("NOT_FOUND", "Produk tidak ditemukan.", 404);

    await prisma.product.update({
      where: { id: existing.id },
      data: { isActive: false },
    });
    return okResponse({ disabled: true });
  } catch (error) {
    return handleApiError(error);
  }
}
