import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { generateWebhookSecret } from "@/server/modules/webhooks/dispatcher";
import { createWebhookSchema } from "@/shared/schemas/phase3";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "business:settings");
    const hooks = await prisma.webhookEndpoint.findMany({
      where: { businessId: ctx.business.id },
      orderBy: { createdAt: "desc" },
    });
    return okResponse(hooks);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "business:settings");
    const input = createWebhookSchema.parse(await req.json());
    const created = await prisma.webhookEndpoint.create({
      data: {
        businessId: ctx.business.id,
        url: input.url,
        secret: generateWebhookSecret(),
        eventsJson: input.events,
        isActive: true,
      },
    });
    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
