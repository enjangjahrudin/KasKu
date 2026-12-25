import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { importBankStatement } from "@/server/modules/reconciliation/service";
import { importBankStatementSchema } from "@/shared/schemas/phase2b";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "cashbook:write");
    const input = importBankStatementSchema.parse(await req.json());
    return okResponse(await importBankStatement(ctx, input), 201);
  } catch (error) {
    return handleApiError(error);
  }
}
