import { appConfig } from "@/server/config/env";
import { prisma } from "@/server/db";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { settleGatewayTransaction } from "@/server/modules/payment-gateway/service";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ externalId: string }> }
) {
  try {
    if (appConfig.paymentGatewayProvider !== "MOCK") {
      throw new AppError(
        "MOCK_DISABLED",
        "Endpoint simulasi pembayaran hanya tersedia saat PAYMENT_GATEWAY_PROVIDER=mock.",
        403
      );
    }

    const { externalId } = await context.params;
    const body = (await req.json().catch(() => ({}))) as { paymentMethod?: string };

    const gwTx = await prisma.paymentGatewayTransaction.findUnique({
      where: {
        provider_externalId: {
          provider: "MOCK",
          externalId,
        },
      },
      include: { invoice: { select: { publicToken: true } } },
    });

    if (!gwTx) {
      throw new AppError("NOT_FOUND", "Transaksi checkout tidak ditemukan.", 404);
    }

    const result = await settleGatewayTransaction({
      provider: "MOCK",
      externalId,
      paidAmount: gwTx.amount.toString(),
      paymentMethod: body.paymentMethod || "QRIS",
      rawPayload: { simulated: true, paymentMethod: body.paymentMethod || "QRIS" },
    });

    return okResponse({
      ...result,
      returnUrl: `/p/inv/${gwTx.invoice.publicToken}`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
