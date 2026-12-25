import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { adjustProductStock } from "@/server/modules/inventory/service";
import { stockAdjustmentSchema } from "@/shared/schemas/phase2b";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "products:write");
    const body = await req.json();
    const input = stockAdjustmentSchema.parse(body);
    const movement = await adjustProductStock(ctx, input);
    return okResponse(movement, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
