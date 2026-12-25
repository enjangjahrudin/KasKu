import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { stampInvoiceEmeterai } from "@/server/modules/emeterai/service";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "invoices:write");
    const updated = await stampInvoiceEmeterai(ctx, id);
    return okResponse(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
