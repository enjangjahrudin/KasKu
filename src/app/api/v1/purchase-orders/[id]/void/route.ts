import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { voidPurchaseOrder } from "@/server/modules/purchases/service";
import { voidReasonSchema } from "@/shared/schemas/master";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "expenses:void");
    const { reason } = voidReasonSchema.parse(await req.json());
    return okResponse(await voidPurchaseOrder(ctx, id, reason));
  } catch (error) {
    return handleApiError(error);
  }
}
