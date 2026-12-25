import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { createOrReuseInvoicePaymentLink } from "@/server/modules/payment-gateway/service";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "invoices:read");
    const origin = new URL(req.url).origin;
    const gwTx = await createOrReuseInvoicePaymentLink(id, origin, {
      expectedBusinessId: ctx.business.id,
    });
    return okResponse(gwTx, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
