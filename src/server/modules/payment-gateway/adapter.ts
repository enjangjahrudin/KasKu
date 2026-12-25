import crypto from "node:crypto";
import { appConfig, type PaymentGatewayMode } from "../../config/env";
import { AppError } from "../../lib/errors";

export interface GatewayCheckoutInput {
  provider: PaymentGatewayMode;
  externalId: string;
  amount: string;
  invoiceNo: string;
  customerName: string;
  customerEmail?: string | null;
  origin: string;
  returnUrl?: string;
}

export interface GatewayCheckoutResult {
  externalId: string;
  checkoutUrl: string;
  expiresAt: Date;
  rawPayload: Record<string, unknown>;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signMockWebhook(externalId: string, secret = appConfig.authSecret): string {
  return crypto.createHmac("sha256", secret).update(externalId).digest("hex");
}

export function verifyMockSignature(
  signatureHeader: string | null,
  externalId: string,
  secret = appConfig.authSecret
): boolean {
  if (!signatureHeader || !externalId) return false;
  const expected = signMockWebhook(externalId, secret);
  return safeEqual(signatureHeader.trim(), expected);
}

export function verifyXenditWebhook(
  tokenHeader: string | null,
  expectedToken = appConfig.xenditWebhookToken
): boolean {
  if (!tokenHeader || !expectedToken) return false;
  return safeEqual(tokenHeader.trim(), expectedToken.trim());
}

export function verifyMidtransSignature(params: {
  orderId: string;
  statusCode: string;
  grossAmount: string;
  signatureKey: string;
  serverKey?: string;
}): boolean {
  const key = params.serverKey ?? appConfig.midtransServerKey;
  if (!key || !params.signatureKey) return false;
  const digest = crypto
    .createHash("sha512")
    .update(`${params.orderId}${params.statusCode}${params.grossAmount}${key}`)
    .digest("hex");
  return safeEqual(params.signatureKey.trim(), digest);
}

export async function createGatewayCheckout(
  input: GatewayCheckoutInput
): Promise<GatewayCheckoutResult> {
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  if (input.provider === "MOCK") {
    const checkoutUrl = `${input.origin}/p/pay/${input.externalId}`;
    return {
      externalId: input.externalId,
      checkoutUrl,
      expiresAt,
      rawPayload: {
        mode: "MOCK_SANDBOX",
        externalId: input.externalId,
        amount: input.amount,
      },
    };
  }

  if (input.provider === "XENDIT") {
    if (!appConfig.xenditSecretKey) {
      throw new AppError(
        "GATEWAY_NOT_CONFIGURED",
        "XENDIT_SECRET_KEY belum dikonfigurasi pada server.",
        503
      );
    }

    const auth = Buffer.from(`${appConfig.xenditSecretKey}:`).toString("base64");
    const res = await fetch("https://api.xendit.co/v2/invoices", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        external_id: input.externalId,
        amount: Math.round(Number(input.amount)),
        description: `Pembayaran Invoice ${input.invoiceNo}`,
        customer: {
          given_names: input.customerName,
          ...(input.customerEmail ? { email: input.customerEmail } : {}),
        },
        ...(input.returnUrl ? { success_redirect_url: input.returnUrl } : {}),
        currency: "IDR",
        invoice_duration: 86400,
      }),
    });

    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok || typeof data.invoice_url !== "string") {
      throw new AppError(
        "GATEWAY_ERROR",
        "Gagal membuat tautan pembayaran Xendit.",
        502,
        data
      );
    }

    return {
      externalId: input.externalId,
      checkoutUrl: data.invoice_url,
      expiresAt:
        typeof data.expiry_date === "string"
          ? new Date(data.expiry_date)
          : expiresAt,
      rawPayload: data,
    };
  }

  // MIDTRANS Snap
  if (!appConfig.midtransServerKey) {
    throw new AppError(
      "GATEWAY_NOT_CONFIGURED",
      "MIDTRANS_SERVER_KEY belum dikonfigurasi pada server.",
      503
    );
  }

  const baseUrl = appConfig.midtransIsProduction
    ? "https://app.midtrans.com/snap/v1/transactions"
    : "https://app.sandbox.midtrans.com/snap/v1/transactions";
  const auth = Buffer.from(`${appConfig.midtransServerKey}:`).toString("base64");

  const res = await fetch(baseUrl, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: input.externalId,
        gross_amount: Math.round(Number(input.amount)),
      },
      customer_details: {
        first_name: input.customerName,
        ...(input.customerEmail ? { email: input.customerEmail } : {}),
      },
      item_details: [
        {
          id: input.invoiceNo,
          price: Math.round(Number(input.amount)),
          quantity: 1,
          name: `Invoice ${input.invoiceNo}`.slice(0, 50),
        },
      ],
    }),
  });

  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok || typeof data.redirect_url !== "string") {
    throw new AppError(
      "GATEWAY_ERROR",
      "Gagal membuat tautan pembayaran Midtrans.",
      502,
      data
    );
  }

  return {
    externalId: input.externalId,
    checkoutUrl: data.redirect_url,
    expiresAt,
    rawPayload: data,
  };
}
