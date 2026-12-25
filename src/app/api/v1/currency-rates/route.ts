import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { parseDateOnly } from "@/server/lib/dates";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { createCurrencyRateSchema } from "@/shared/schemas/phase3";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req);
    const rates = await prisma.currencyRate.findMany({
      where: { businessId: ctx.business.id },
      orderBy: [{ effectiveDate: "desc" }, { fromCurrency: "asc" }],
      take: 100,
    });
    return okResponse(rates);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "business:settings");
    const input = createCurrencyRateSchema.parse(await req.json());
    const effectiveDate = parseDateOnly(input.effectiveDate);

    const saved = await prisma.currencyRate.upsert({
      where: {
        businessId_fromCurrency_toCurrency_effectiveDate: {
          businessId: ctx.business.id,
          fromCurrency: input.fromCurrency,
          toCurrency: input.toCurrency,
          effectiveDate,
        },
      },
      update: { rate: input.rate },
      create: {
        businessId: ctx.business.id,
        fromCurrency: input.fromCurrency,
        toCurrency: input.toCurrency,
        rate: input.rate,
        effectiveDate,
      },
    });
    return okResponse(saved, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
