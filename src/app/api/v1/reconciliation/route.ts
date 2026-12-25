import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { getReconciliationView } from "@/server/modules/reconciliation/service";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "cashbook:read");
    const walletId = new URL(req.url).searchParams.get("financialAccountId")?.trim();
    if (!walletId) {
      throw new AppError("VALIDATION_ERROR", "Parameter financialAccountId wajib diisi.", 400);
    }
    return okResponse(await getReconciliationView(ctx.business.id, walletId));
  } catch (error) {
    return handleApiError(error);
  }
}
