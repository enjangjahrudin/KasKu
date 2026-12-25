import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { createRecurringInvoice } from "@/server/modules/recurring/service";
import { createRecurringInvoiceSchema } from "@/shared/schemas/phase2";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "invoices:read");
    const schedules = await prisma.recurringInvoice.findMany({
      where: { businessId: ctx.business.id },
      include: {
        contact: { select: { id: true, name: true, companyName: true } },
        costCenter: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ isActive: "desc" }, { nextRunDate: "asc" }],
    });
    return okResponse(schedules);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "invoices:write");
    const body = await req.json();
    const input = createRecurringInvoiceSchema.parse(body);
    const created = await createRecurringInvoice(ctx, input);
    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
