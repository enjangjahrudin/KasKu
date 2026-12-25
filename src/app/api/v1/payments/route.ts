import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { recordPayment } from "@/server/modules/payments/service";
import { createPaymentSchema } from "@/shared/schemas/invoices";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "payments:read");
    const url = new URL(req.url);
    const direction = url.searchParams.get("direction")?.trim();

    const rows = await prisma.payment.findMany({
      where: {
        businessId: ctx.business.id,
        ...(direction && ["IN", "OUT"].includes(direction)
          ? { direction: direction as "IN" | "OUT" }
          : {}),
      },
      include: {
        financialAccount: { select: { id: true, name: true } },
        contact: { select: { id: true, name: true, companyName: true } },
        allocations: {
          include: {
            invoice: { select: { id: true, invoiceNo: true } },
            expense: { select: { id: true, expenseNo: true, description: true } },
          },
        },
      },
      orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
      take: 200,
    });

    return okResponse(rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "payments:write");
    const body = await req.json();
    const input = createPaymentSchema.parse(body);
    const created = await recordPayment(ctx, input);
    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
