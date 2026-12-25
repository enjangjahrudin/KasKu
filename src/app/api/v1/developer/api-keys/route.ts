import { appConfig } from "@/server/config/env";
import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { generateApiKey } from "@/server/modules/webhooks/dispatcher";
import { isWithinPlanLimit } from "@/shared/constants/plans";
import { createApiKeySchema } from "@/shared/schemas/phase3";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "business:settings");
    const keys = await prisma.apiKey.findMany({
      where: { businessId: ctx.business.id },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        scopesJson: true,
        lastUsedAt: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return okResponse(keys);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "business:settings");
    const planCheck = isWithinPlanLimit({
      appMode: appConfig.appMode,
      planCode: ctx.business.planCode,
      resource: "apiAccess",
    });
    if (!planCheck.allowed) {
      throw new AppError("PLAN_LIMIT", planCheck.reason || "Fitur tidak tersedia di paket ini.", 403);
    }

    const input = createApiKeySchema.parse(await req.json());
    const { rawKey, keyPrefix, keyHash } = generateApiKey();

    const created = await prisma.apiKey.create({
      data: {
        businessId: ctx.business.id,
        name: input.name,
        keyPrefix,
        keyHash,
        scopesJson: input.scopes,
        isActive: true,
        createdBy: ctx.user.id,
      },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        scopesJson: true,
        isActive: true,
        createdAt: true,
      },
    });

    // rawKey hanya dikembalikan SATU KALI saat pembuatan
    return okResponse({ ...created, rawKey }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
