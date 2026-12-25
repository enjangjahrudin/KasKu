import crypto from "node:crypto";
import type { PaymentGatewayProvider, PaymentMethod, Prisma } from "@prisma/client";
import { appConfig } from "../../config/env";
import { prisma } from "../../db";
import type { BusinessContext } from "../../lib/auth";
import { formatDateISO } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { dec, toMoneyString } from "../../lib/money";
import { recordPayment } from "../payments/service";
import { createGatewayCheckout } from "./adapter";

function mapGatewayMethod(raw?: string | null): PaymentMethod {
  const upper = (raw || "").toUpperCase();
  if (upper.includes("QRIS")) return "QRIS";
  if (upper.includes("VA") || upper.includes("VIRTUAL")) return "VIRTUAL_ACCOUNT";
  if (
    upper.includes("EWALLET") ||
    upper.includes("OVO") ||
    upper.includes("DANA") ||
    upper.includes("GOPAY") ||
    upper.includes("SHOPEE")
  ) {
    return "EWALLET";
  }
  if (upper.includes("CARD") || upper.includes("CREDIT")) return "CREDIT_CARD";
  if (upper.includes("CASH")) return "CASH";
  return "BANK_TRANSFER";
}

export async function createOrReuseInvoicePaymentLink(
  invoiceId: string,
  origin: string,
  options?: { expectedBusinessId?: string }
) {
  const invoice = await prisma.invoice.findFirst({
    where: {
      id: invoiceId,
      docType: "INVOICE",
      ...(options?.expectedBusinessId
        ? { businessId: options.expectedBusinessId }
        : {}),
    },
    include: {
      contact: { select: { name: true, companyName: true, email: true } },
      business: { select: { id: true, name: true } },
    },
  });

  if (!invoice) {
    throw new AppError("NOT_FOUND", "Invoice tidak ditemukan.", 404);
  }
  if (invoice.status !== "SENT" && invoice.status !== "PARTIAL") {
    throw new AppError(
      "INVALID_STATUS",
      "Payment link hanya dapat dibuat untuk invoice yang belum lunas (SENT / PARTIAL).",
      409
    );
  }

  const balanceDec = dec(invoice.balanceDue.toString());
  if (!balanceDec.greaterThan(0)) {
    throw new AppError("ALREADY_PAID", "Invoice ini sudah lunas.", 409);
  }

  const provider = appConfig.paymentGatewayProvider;
  const amountStr = toMoneyString(balanceDec);
  const now = new Date();

  const existing = await prisma.paymentGatewayTransaction.findFirst({
    where: {
      businessId: invoice.businessId,
      invoiceId: invoice.id,
      provider,
      status: "PENDING",
      amount: amountStr,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    orderBy: { createdAt: "desc" },
  });

  if (existing) {
    return existing;
  }

  const externalId = `kasku-${invoice.id.slice(0, 8)}-${Date.now()}-${crypto
    .randomBytes(3)
    .toString("hex")}`;

  const checkout = await createGatewayCheckout({
    provider,
    externalId,
    amount: amountStr,
    invoiceNo: invoice.invoiceNo,
    customerName: invoice.contact.companyName || invoice.contact.name,
    customerEmail: invoice.contact.email,
    origin,
    returnUrl: `${origin}/p/inv/${invoice.publicToken}`,
  });

  const created = await prisma.paymentGatewayTransaction.create({
    data: {
      businessId: invoice.businessId,
      invoiceId: invoice.id,
      provider,
      externalId: checkout.externalId,
      checkoutUrl: checkout.checkoutUrl,
      amount: amountStr,
      status: "PENDING",
      expiresAt: checkout.expiresAt,
      rawPayloadJson: checkout.rawPayload as Prisma.InputJsonValue,
    },
  });

  return created;
}

export async function settleGatewayTransaction(params: {
  provider: PaymentGatewayProvider;
  externalId: string;
  paidAmount?: string;
  paymentMethod?: string | null;
  rawPayload?: Record<string, unknown>;
}) {
  const gwTx = await prisma.paymentGatewayTransaction.findUnique({
    where: {
      provider_externalId: {
        provider: params.provider,
        externalId: params.externalId,
      },
    },
    include: {
      invoice: {
        include: {
          business: true,
          creator: true,
        },
      },
    },
  });

  if (!gwTx) {
    throw new AppError(
      "NOT_FOUND",
      "Transaksi payment gateway tidak ditemukan.",
      404
    );
  }

  if (gwTx.status === "PAID") {
    return { alreadySettled: true, gatewayTx: gwTx };
  }

  const invoice = gwTx.invoice;
  const amountToSettle = params.paidAmount
    ? toMoneyString(params.paidAmount)
    : gwTx.amount.toString();

  // Pilih dompet penampungan: GATEWAY_SETTLEMENT -> BANK -> dompet aktif pertama
  const wallets = await prisma.financialAccount.findMany({
    where: { businessId: invoice.businessId, isActive: true },
    orderBy: { createdAt: "asc" },
  });
  const targetWallet =
    wallets.find((w) => w.walletType === "GATEWAY_SETTLEMENT") ??
    wallets.find((w) => w.walletType === "BANK") ??
    wallets[0];

  if (!targetWallet) {
    throw new AppError(
      "NO_WALLET",
      "Tidak ada rekening kas/bank aktif untuk menerima settlement pembayaran.",
      422
    );
  }

  const syntheticCtx: BusinessContext = {
    user: invoice.creator,
    business: invoice.business,
    membership: {
      id: "gateway-webhook",
      businessId: invoice.businessId,
      userId: invoice.createdBy,
      role: "OWNER",
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    role: "OWNER",
  };

  const settledAmount =
    dec(amountToSettle).greaterThan(dec(invoice.balanceDue.toString()))
      ? toMoneyString(invoice.balanceDue.toString())
      : amountToSettle;

  const payment = await recordPayment(syntheticCtx, {
    direction: "IN",
    contactId: invoice.contactId,
    financialAccountId: targetWallet.id,
    paymentDate: formatDateISO(new Date()),
    amount: settledAmount,
    withholdingTaxAmount: "0.00",
    method: mapGatewayMethod(params.paymentMethod),
    referenceNo: params.externalId,
    notes: `Pembayaran otomatis via ${params.provider} (${params.paymentMethod || "Online"})`,
    idempotencyKey: `gw:${params.provider}:${params.externalId}`,
    allocations: [{ invoiceId: invoice.id, allocatedAmount: settledAmount }],
  });

  const updated = await prisma.paymentGatewayTransaction.update({
    where: { id: gwTx.id },
    data: {
      status: "PAID",
      paymentMethod: params.paymentMethod || "ONLINE",
      paidAt: new Date(),
      paymentId: payment.id,
      rawPayloadJson: (params.rawPayload ?? gwTx.rawPayloadJson ?? {}) as Prisma.InputJsonValue,
    },
  });

  return { alreadySettled: false, gatewayTx: updated, payment };
}
