import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { updateDraftInvoice } from "@/server/modules/invoices/service";
import { createInvoiceSchema } from "@/shared/schemas/invoices";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "invoices:read");

    const invoice = await prisma.invoice.findFirst({
      where: { id, businessId: ctx.business.id },
      include: {
        contact: true,
        costCenter: { select: { id: true, code: true, name: true } },
        items: {
          include: { taxRate: { select: { id: true, name: true, rate: true, taxType: true } } },
          orderBy: { sortOrder: "asc" },
        },
        paymentAllocations: {
          include: {
            payment: {
              include: {
                financialAccount: { select: { id: true, name: true } },
              },
            },
          },
          orderBy: { payment: { paymentDate: "desc" } },
        },
      },
    });

    if (!invoice) {
      throw new AppError("NOT_FOUND", "Invoice tidak ditemukan.", 404);
    }

    return okResponse(invoice);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "invoices:write");
    const body = await req.json();
    const input = createInvoiceSchema.parse(body);
    const updated = await updateDraftInvoice(ctx, id, input);
    return okResponse(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
