import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import {
  verifyMidtransSignature,
  verifyMockSignature,
  verifyXenditWebhook,
} from "@/server/modules/payment-gateway/adapter";
import { settleGatewayTransaction } from "@/server/modules/payment-gateway/service";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ provider: string }> }
) {
  try {
    const { provider } = await context.params;
    const upper = provider.toUpperCase();
    const payload = (await req.json()) as Record<string, unknown>;

    if (upper === "MOCK") {
      const externalId = String(payload.externalId || "");
      const sig = req.headers.get("x-mock-signature");
      if (!verifyMockSignature(sig, externalId)) {
        throw new AppError("INVALID_SIGNATURE", "Signature webhook mock tidak valid.", 401);
      }
      const res = await settleGatewayTransaction({
        provider: "MOCK",
        externalId,
        paidAmount: payload.amount ? String(payload.amount) : undefined,
        paymentMethod: String(payload.paymentMethod || "QRIS"),
        rawPayload: payload,
      });
      return okResponse(res);
    }

    if (upper === "XENDIT") {
      const token = req.headers.get("x-callback-token");
      if (!verifyXenditWebhook(token)) {
        throw new AppError("INVALID_SIGNATURE", "Callback token Xendit tidak valid.", 401);
      }
      const status = String(payload.status || "").toUpperCase();
      if (status !== "PAID" && status !== "SETTLED") {
        return okResponse({ ignored: true, status });
      }
      const res = await settleGatewayTransaction({
        provider: "XENDIT",
        externalId: String(payload.external_id || ""),
        paidAmount: payload.paid_amount
          ? String(payload.paid_amount)
          : payload.amount
            ? String(payload.amount)
            : undefined,
        paymentMethod: String(payload.payment_method || payload.payment_channel || "VIRTUAL_ACCOUNT"),
        rawPayload: payload,
      });
      return okResponse(res);
    }

    if (upper === "MIDTRANS") {
      const orderId = String(payload.order_id || "");
      const statusCode = String(payload.status_code || "");
      const grossAmount = String(payload.gross_amount || "");
      const signatureKey = String(payload.signature_key || "");

      if (
        !verifyMidtransSignature({
          orderId,
          statusCode,
          grossAmount,
          signatureKey,
        })
      ) {
        throw new AppError("INVALID_SIGNATURE", "Signature Midtrans tidak valid.", 401);
      }

      const txStatus = String(payload.transaction_status || "").toLowerCase();
      const fraudStatus = String(payload.fraud_status || "accept").toLowerCase();
      const isPaid =
        txStatus === "settlement" ||
        (txStatus === "capture" && fraudStatus === "accept");

      if (!isPaid) {
        return okResponse({ ignored: true, transactionStatus: txStatus });
      }

      const res = await settleGatewayTransaction({
        provider: "MIDTRANS",
        externalId: orderId,
        paidAmount: grossAmount || undefined,
        paymentMethod: String(payload.payment_type || "QRIS"),
        rawPayload: payload,
      });
      return okResponse(res);
    }

    throw new AppError("UNKNOWN_PROVIDER", "Provider payment gateway tidak dikenal.", 400);
  } catch (error) {
    return handleApiError(error);
  }
}
