import { prisma } from "@/server/db";
import { requireBusinessContext } from "@/server/lib/auth";
import { AppError, handleApiError, okResponse } from "@/server/lib/errors";
import { contactSchema, normalizeIndoPhone } from "@/shared/schemas/master";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "contacts:read");
    const contact = await prisma.contact.findFirst({
      where: { id, businessId: ctx.business.id },
    });
    if (!contact) throw new AppError("NOT_FOUND", "Kontak tidak ditemukan.", 404);
    return okResponse(contact);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "contacts:write");
    const existing = await prisma.contact.findFirst({
      where: { id, businessId: ctx.business.id },
    });
    if (!existing) throw new AppError("NOT_FOUND", "Kontak tidak ditemukan.", 404);

    const body = await req.json();
    const input = contactSchema.parse(body);

    const updated = await prisma.contact.update({
      where: { id: existing.id },
      data: {
        type: input.type,
        name: input.name,
        companyName: input.companyName || null,
        phone: normalizeIndoPhone(input.phone),
        email: input.email || null,
        address: input.address || null,
        npwp: input.npwp || null,
        paymentTermDays: input.paymentTermDays,
        notes: input.notes || null,
      },
    });
    return okResponse(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireBusinessContext(req, "contacts:write");
    const existing = await prisma.contact.findFirst({
      where: { id, businessId: ctx.business.id },
    });
    if (!existing) throw new AppError("NOT_FOUND", "Kontak tidak ditemukan.", 404);

    // Soft disable agar riwayat invoice/jurnal tetap utuh
    await prisma.contact.update({
      where: { id: existing.id },
      data: { isActive: false },
    });
    return okResponse({ disabled: true });
  } catch (error) {
    return handleApiError(error);
  }
}
