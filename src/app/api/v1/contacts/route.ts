import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { handleApiError, okResponse } from "@/server/lib/errors";
import { contactSchema, normalizeIndoPhone } from "@/shared/schemas/master";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "contacts:read");
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim();
    const type = url.searchParams.get("type")?.trim();

    const contacts = await prisma.contact.findMany({
      where: {
        businessId: ctx.business.id,
        isActive: true,
        ...(type && ["CUSTOMER", "SUPPLIER", "BOTH"].includes(type)
          ? {
              OR: [
                { type: type as "CUSTOMER" | "SUPPLIER" | "BOTH" },
                ...(type !== "BOTH" ? [{ type: "BOTH" as const }] : []),
              ],
            }
          : {}),
        ...(q
          ? {
              AND: [
                {
                  OR: [
                    { name: { contains: q, mode: "insensitive" } },
                    { companyName: { contains: q, mode: "insensitive" } },
                    { phone: { contains: q, mode: "insensitive" } },
                    { email: { contains: q, mode: "insensitive" } },
                  ],
                },
              ],
            }
          : {}),
      },
      orderBy: { name: "asc" },
    });

    return okResponse(contacts);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireBusinessContext(req, "contacts:write");
    const body = await req.json();
    const input = contactSchema.parse(body);

    const created = await prisma.contact.create({
      data: {
        businessId: ctx.business.id,
        type: input.type,
        name: input.name,
        companyName: input.companyName || null,
        phone: normalizeIndoPhone(input.phone),
        email: input.email || null,
        address: input.address || null,
        npwp: input.npwp || null,
        paymentTermDays: input.paymentTermDays,
        notes: input.notes || null,
        isActive: true,
      },
    });

    return okResponse(created, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
