import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { voidCashTransaction } from "@/server/modules/cashbook/service";
import { voidReasonSchema } from "@/shared/schemas/master";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "cashbook:void");
    const body = await req.json();
    const { reason } = voidReasonSchema.parse(body);
    const updated = await voidCashTransaction(ctx, id, reason);
    return okResponse(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
