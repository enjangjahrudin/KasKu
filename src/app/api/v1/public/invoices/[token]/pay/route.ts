import { prisma } from "@/server/db";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { createOrReuseInvoicePaymentLink } from "@/server/modules/payment-gateway/service";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const invoice = await prisma.invoice.findUnique({
      where: { publicToken: token },
      select: { id: true, status: true, docType: true },
    });

    if (!invoice || invoice.docType !== "INVOICE") {
      throw new AppError("NOT_FOUND", "Invoice tidak ditemukan.", 404);
    }

    const origin = new URL(req.url).origin;
    const gwTx = await createOrReuseInvoicePaymentLink(invoice.id, origin);

    return okResponse({
      provider: gwTx.provider,
      externalId: gwTx.externalId,
      checkoutUrl: gwTx.checkoutUrl,
      amount: gwTx.amount.toString(),
      status: gwTx.status,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
