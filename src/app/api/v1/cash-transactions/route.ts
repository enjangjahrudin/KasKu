import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { parseDateOnly } from "@/server/lib/dates";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { createCashTransaction } from "@/server/modules/cashbook/service";
import { createCashTxSchema } from "@/shared/schemas/cashbook";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "cashbook:read");
    const url = new URL(req.url);
    const txType = url.searchParams.get("txType")?.trim();
    const walletId = url.searchParams.get("financialAccountId")?.trim();
    const from = url.searchParams.get("from")?.trim();
    const to = url.searchParams.get("to")?.trim();
    const q = url.searchParams.get("q")?.trim();

    const rows = await prisma.cashTransaction.findMany({
      where: {
        businessId: ctx.business.id,
        ...(txType && ["CASH_IN", "CASH_OUT", "TRANSFER"].includes(txType)
          ? { txType: txType as "CASH_IN" | "CASH_OUT" | "TRANSFER" }
          : {}),
        ...(walletId
          ? {
              OR: [
                { fromFinancialAccountId: walletId },
                { toFinancialAccountId: walletId },
              ],
            }
          : {}),
        ...(from || to
          ? {
              txDate: {
                ...(from ? { gte: parseDateOnly(from) } : {}),
                ...(to ? { lte: parseDateOnly(to) } : {}),
              },
            }
          : {}),
        ...(q
          ? {
              AND: [
                {
                  OR: [
                    { description: { contains: q, mode: "insensitive" } },
                    { txNo: { contains: q, mode: "insensitive" } },
                  ],
                },
              ],
            }
          : {}),
      },
      include: {
        fromFinancialAccount: { select: { id: true, name: true } },
        toFinancialAccount: { select: { id: true, name: true } },
        counterpartAccount: { select: { id: true, code: true, name: true } },
        contact: { select: { id: true, name: true } },
      },
      orderBy: [{ txDate: "desc" }, { createdAt: "desc" }],
      take: 200,
    });

    return okResponse(rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = createCashTxSchema.parse(body);
    const permission =
      input.txType === "TRANSFER" ? "cashbook:transfer" : "cashbook:write";
    const ctx = await requireBusinessContext(req, permission);
    const created = await createCashTransaction(ctx, input);
    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
