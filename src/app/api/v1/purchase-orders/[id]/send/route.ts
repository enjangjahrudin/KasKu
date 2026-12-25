import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { sendPurchaseOrder } from "@/server/modules/purchases/service";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "expenses:write");
    return okResponse(await sendPurchaseOrder(ctx, id));
  } catch (error) {
    return handleApiError(error);
  }
}
