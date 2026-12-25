import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { setBankLineStatus } from "@/server/modules/reconciliation/service";
import { updateBankLineStatusSchema } from "@/shared/schemas/phase2b";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "cashbook:write");
    const { status } = updateBankLineStatusSchema.parse(await req.json());
    return okResponse(await setBankLineStatus(ctx, id, status));
  } catch (error) {
    return handleApiError(error);
  }
}
