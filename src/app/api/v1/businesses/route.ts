import { prisma } from "@/server/db";
import { requireAuth, setActiveBusinessCookie } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { createBusinessWithPreset } from "@/server/modules/businesses/service";
import { createBusinessSchema } from "@/shared/schemas/business";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireAuth(req);

    const memberships = await prisma.businessMember.findMany({
      where: { userId: user.id, status: "ACTIVE" },
      include: {
        business: true,
      },
      orderBy: { createdAt: "asc" },
    });

    return okResponse(
      memberships.map((m) => ({
        ...m.business,
        role: m.role,
      }))
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth(req);
    const body = await req.json();
    const input = createBusinessSchema.parse(body);

    const business = await createBusinessWithPreset({
      userId: user.id,
      name: input.name,
      businessType: input.businessType,
      phone: input.phone,
      email: input.email,
      address: input.address,
      brandColor: input.brandColor,
      openingCashName: input.openingCashName,
      openingCashBalance: input.openingCashBalance,
      openingBankName: input.openingBankName,
      openingBankAccountNumber: input.openingBankAccountNumber,
      openingBankAccountHolder: input.openingBankAccountHolder,
      openingBankBalance: input.openingBankBalance,
    });

    await setActiveBusinessCookie(business.id);

    return okResponse(business, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
