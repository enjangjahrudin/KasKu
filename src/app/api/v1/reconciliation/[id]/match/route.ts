import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { matchBankStatementLine } from "@/server/modules/reconciliation/service";
import { matchBankLineSchema } from "@/shared/schemas/phase2b";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "cashbook:write");
    const { journalLineId } = matchBankLineSchema.parse(await req.json());
    return okResponse(await matchBankStatementLine(ctx, id, journalLineId));
  } catch (error) {
    return handleApiError(error);
  }
}
