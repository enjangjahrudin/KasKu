import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { signWebhookPayload } from "@/server/modules/webhooks/dispatcher";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "business:settings");
    const ep = await prisma.webhookEndpoint.findFirst({
      where: { id, businessId: ctx.business.id },
    });
    if (!ep) throw new AppError("NOT_FOUND", "Webhook tidak ditemukan.", 404);

    const payloadString = JSON.stringify({
      event: "webhook.test",
      businessId: ctx.business.id,
      createdAt: new Date().toISOString(),
      data: { message: "Test ping dari Kasku" },
    });

    let statusCode = 0;
    try {
      const res = await fetch(ep.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Kasku-Event": "webhook.test",
          "X-Kasku-Signature": signWebhookPayload(payloadString, ep.secret),
        },
        body: payloadString,
        signal: AbortSignal.timeout(5000),
      });
      statusCode = res.status;
    } catch {
      statusCode = 0;
    }

    await prisma.webhookEndpoint.update({
      where: { id: ep.id },
      data: { lastTriggeredAt: new Date(), lastStatusCode: statusCode },
    });

    return okResponse({ statusCode, ok: statusCode >= 200 && statusCode < 300 });
  } catch (error) {
    return handleApiError(error);
  }
}
