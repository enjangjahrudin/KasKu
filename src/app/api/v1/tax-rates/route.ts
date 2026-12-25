import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { taxRateSchema } from "@/shared/schemas/master";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req);
    const taxes = await prisma.taxRate.findMany({
      where: { businessId: ctx.business.id, isActive: true },
      orderBy: { name: "asc" },
    });
    return okResponse(taxes);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "business:settings");
    const body = await req.json();
    const input = taxRateSchema.parse(body);

    const salesKey = input.taxType === "WITHHOLDING" ? "PPH23_PREPAID" : "PPN_OUT";
    const purchaseKey = input.taxType === "WITHHOLDING" ? "PPH_PAYABLE" : "PPN_IN";

    const [salesAcc, purchaseAcc] = await Promise.all([
      prisma.account.findFirst({ where: { businessId: ctx.business.id, systemKey: salesKey } }),
      prisma.account.findFirst({ where: { businessId: ctx.business.id, systemKey: purchaseKey } }),
    ]);

    if (!salesAcc || !purchaseAcc) {
      throw new AppError("MISSING_SYSTEM_ACCOUNT", "Akun sistem pajak tidak ditemukan.", 500);
    }

    const created = await prisma.taxRate.create({
      data: {
        businessId: ctx.business.id,
        name: input.name,
        rate: input.rate,
        taxType: input.taxType,
        salesAccountId: salesAcc.id,
        purchaseAccountId: purchaseAcc.id,
        isDefault: input.isDefault,
        isActive: true,
      },
    });
    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
