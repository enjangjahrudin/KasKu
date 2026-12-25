import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { convertQuotationToInvoice } from "@/server/modules/invoices/service";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "invoices:write");
    const invoice = await convertQuotationToInvoice(ctx, id);
    return okResponse(invoice, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
