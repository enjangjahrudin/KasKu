import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { voidExpense } from "@/server/modules/expenses/service";
import { voidReasonSchema } from "@/shared/schemas/master";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "expenses:void");
    const body = await req.json();
    const { reason } = voidReasonSchema.parse(body);
    const updated = await voidExpense(ctx, id, reason);
    return okResponse(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
