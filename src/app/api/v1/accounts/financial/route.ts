import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import {
  createFinancialAccount,
  listFinancialAccountsWithBalances,
} from "@/server/modules/cashbook/service";
import { financialAccountSchema } from "@/shared/schemas/master";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "cashbook:read");
    const wallets = await listFinancialAccountsWithBalances(ctx.business.id);
    return okResponse(wallets);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "business:settings");
    const body = await req.json();
    const input = financialAccountSchema.parse(body);
    const created = await createFinancialAccount(ctx, input);
    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
