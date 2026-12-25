import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { markDeliveryNoteDelivered } from "@/server/modules/deliveries/service";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "invoices:write");
    return okResponse(await markDeliveryNoteDelivered(ctx, id));
  } catch (error) {
    return handleApiError(error);
  }
}
