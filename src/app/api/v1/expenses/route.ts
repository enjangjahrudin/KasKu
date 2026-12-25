import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { parseDateOnly } from "@/server/lib/dates";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { createExpense } from "@/server/modules/expenses/service";
import { createExpenseSchema } from "@/shared/schemas/expenses";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "expenses:read");
    const url = new URL(req.url);
    const status = url.searchParams.get("status")?.trim();
    const q = url.searchParams.get("q")?.trim();
    const from = url.searchParams.get("from")?.trim();
    const to = url.searchParams.get("to")?.trim();

    const rows = await prisma.expense.findMany({
      where: {
        businessId: ctx.business.id,
        ...(status && ["PAID", "UNPAID", "PARTIAL", "VOID"].includes(status)
          ? { paymentStatus: status as "PAID" | "UNPAID" | "PARTIAL" | "VOID" }
          : {}),
        ...(from || to
          ? {
              expenseDate: {
                ...(from ? { gte: parseDateOnly(from) } : {}),
                ...(to ? { lte: parseDateOnly(to) } : {}),
              },
            }
          : {}),
        ...(q
          ? {
              OR: [
                { description: { contains: q, mode: "insensitive" } },
                { expenseNo: { contains: q, mode: "insensitive" } },
                { contact: { name: { contains: q, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      include: {
        expenseAccount: { select: { id: true, code: true, name: true } },
        financialAccount: { select: { id: true, name: true } },
        contact: { select: { id: true, name: true, companyName: true } },
        taxRate: { select: { id: true, name: true, rate: true } },
        costCenter: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
      take: 200,
    });

    return okResponse(rows);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "expenses:write");
    const body = await req.json();
    const input = createExpenseSchema.parse(body);
    const created = await createExpense(ctx, input);
    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
