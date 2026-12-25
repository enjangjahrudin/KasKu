import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { createInvoice } from "@/server/modules/invoices/service";
import { createInvoiceSchema } from "@/shared/schemas/invoices";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "invoices:read");
    const url = new URL(req.url);
    const docType = url.searchParams.get("docType")?.trim();
    const status = url.searchParams.get("status")?.trim();
    const q = url.searchParams.get("q")?.trim();
    const overdue = url.searchParams.get("overdue") === "true";

    const today = new Date();
    const todayDateOnly = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
    );

    const rows = await prisma.invoice.findMany({
      where: {
        businessId: ctx.business.id,
        ...(docType && ["INVOICE", "QUOTATION"].includes(docType)
          ? { docType: docType as "INVOICE" | "QUOTATION" }
          : {}),
        ...(overdue
          ? {
              docType: "INVOICE",
              status: { in: ["SENT", "PARTIAL"] },
              dueDate: { lt: todayDateOnly },
            }
          : status && ["DRAFT", "SENT", "PARTIAL", "PAID", "VOID"].includes(status)
            ? { status: status as "DRAFT" | "SENT" | "PARTIAL" | "PAID" | "VOID" }
            : {}),
        ...(q
          ? {
              OR: [
                { invoiceNo: { contains: q, mode: "insensitive" } },
                { contact: { name: { contains: q, mode: "insensitive" } } },
                { contact: { companyName: { contains: q, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      include: {
        contact: { select: { id: true, name: true, companyName: true, phone: true } },
        costCenter: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
      take: 200,
    });

    return okResponse(
      rows.map((r) => ({
        ...r,
        isOverdue:
          r.docType === "INVOICE" &&
          (r.status === "SENT" || r.status === "PARTIAL") &&
          new Date(r.dueDate) < todayDateOnly,
      }))
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "invoices:write");
    const body = await req.json();
    const input = createInvoiceSchema.parse(body);
    const created = await createInvoice(ctx, input);
    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
