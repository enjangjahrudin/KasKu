import crypto from "node:crypto";
import { prisma } from "../../db";

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey.trim()).digest("hex");
}

export function generateApiKey(): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const random = crypto.randomBytes(24).toString("base64url");
  const rawKey = `ksk_live_${random}`;
  return {
    rawKey,
    keyPrefix: rawKey.slice(0, 14),
    keyHash: hashApiKey(rawKey),
  };
}

export function generateWebhookSecret(): string {
  return `whsec_${crypto.randomBytes(20).toString("hex")}`;
}

export function signWebhookPayload(payloadString: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(payloadString)
    .digest("hex");
}

export function verifyWebhookPayload(
  payloadString: string,
  secret: string,
  signatureHeader: string | null
): boolean {
  if (!signatureHeader || !secret) return false;
  const expected = signWebhookPayload(payloadString, secret);
  const a = Buffer.from(signatureHeader.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Mengirim event outbound webhook ke endpoint bisnis secara aman (timeout 5s, non-blocking).
 */
export async function dispatchBusinessWebhook(
  businessId: string,
  event: string,
  data: Record<string, unknown>
): Promise<Array<{ endpointId: string; statusCode: number | null; ok: boolean }>> {
  try {
    const endpoints = await prisma.webhookEndpoint.findMany({
      where: { businessId, isActive: true },
    });

    const subscribed = endpoints.filter((ep) => {
      const events = (ep.eventsJson as unknown as string[]) || [];
      return events.includes(event) || events.includes("*");
    });

    if (subscribed.length === 0) return [];

    const payloadString = JSON.stringify({
      id: crypto.randomUUID(),
      event,
      businessId,
      createdAt: new Date().toISOString(),
      data,
    });

    const results = await Promise.all(
      subscribed.map(async (ep) => {
        const signature = signWebhookPayload(payloadString, ep.secret);
        let statusCode: number | null = null;
        let ok = false;

        try {
          const res = await fetch(ep.url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Kasku-Event": event,
              "X-Kasku-Signature": signature,
            },
            body: payloadString,
            signal: AbortSignal.timeout(5000),
          });
          statusCode = res.status;
          ok = res.ok;
        } catch {
          statusCode = 0;
          ok = false;
        }

        await prisma.webhookEndpoint
          .update({
            where: { id: ep.id },
            data: { lastTriggeredAt: new Date(), lastStatusCode: statusCode },
          })
          .catch(() => {});

        return { endpointId: ep.id, statusCode, ok };
      })
    );

    return results;
  } catch {
    return [];
  }
}
