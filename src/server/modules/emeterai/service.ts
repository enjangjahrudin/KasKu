import crypto from "node:crypto";
import { appConfig } from "../../config/env";
import { prisma } from "../../db";
import { writeAuditLog } from "../../lib/audit";
import type { BusinessContext } from "../../lib/auth";
import { AppError } from "../../lib/errors";

export async function stampInvoiceEmeterai(
  ctx: BusinessContext,
  invoiceId: string
) {
  const businessId = ctx.business.id;
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, businessId, docType: "INVOICE" },
  });

  if (!invoice) {
    throw new AppError("NOT_FOUND", "Invoice tidak ditemukan.", 404);
  }
  if (invoice.status === "DRAFT" || invoice.status === "VOID") {
    throw new AppError(
      "INVALID_STATUS",
      "e-Meterai hanya dapat dibubuhkan pada invoice yang sudah diterbitkan (bukan DRAFT/VOID).",
      409
    );
  }
  if (invoice.emeteraiSerial) {
    throw new AppError(
      "ALREADY_STAMPED",
      `Invoice ini sudah memiliki e-Meterai (${invoice.emeteraiSerial}).`,
      409
    );
  }

  let serial: string;
  if (appConfig.emeteraiProvider === "PERURI") {
    if (!appConfig.peruriApiUrl || !appConfig.peruriApiKey) {
      throw new AppError(
        "EMETERAI_NOT_CONFIGURED",
        "PERURI_API_URL dan PERURI_API_KEY belum dikonfigurasi pada server.",
        503
      );
    }

    const res = await fetch(`${appConfig.peruriApiUrl}/stamp`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${appConfig.peruriApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        documentNo: invoice.invoiceNo,
        amount: invoice.totalAmount.toString(),
      }),
      signal: AbortSignal.timeout(10000),
    });

    const data = (await res.json().catch(() => ({}))) as { serialNumber?: string };
    if (!res.ok || !data.serialNumber) {
      throw new AppError(
        "EMETERAI_ERROR",
        "Gagal membubuhkan e-Meterai melalui API Peruri.",
        502,
        data
      );
    }
    serial = data.serialNumber;
  } else {
    // Format nomor seri simulasi sandbox resmi untuk pengembangan / demo
    const ym = new Date().toISOString().slice(0, 7).replace("-", "");
    const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
    serial = `EMET-${ym}-${rand}`;
  }

  const stampedAt = new Date();
  const updated = await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      emeteraiSerial: serial,
      emeteraiStampedAt: stampedAt,
    },
  });

  await writeAuditLog(prisma, {
    businessId,
    userId: ctx.user.id,
    action: "EMETERAI_STAMPED",
    entityType: "Invoice",
    entityId: invoice.id,
    after: {
      provider: appConfig.emeteraiProvider,
      emeteraiSerial: serial,
      stampedAt: stampedAt.toISOString(),
    },
  });

  return updated;
}
