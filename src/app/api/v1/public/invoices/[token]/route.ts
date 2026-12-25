import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { AppError, handleApiError } from "@/server/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const invoice = await prisma.invoice.findUnique({
      where: { publicToken: token },
      select: {
        docType: true,
        invoiceNo: true,
        status: true,
        issueDate: true,
        dueDate: true,
        currency: true,
        subtotal: true,
        discountAmount: true,
        taxAmount: true,
        withholdingAmount: true,
        shippingAmount: true,
        totalAmount: true,
        paidAmount: true,
        balanceDue: true,
        notes: true,
        terms: true,
        contact: {
          select: { name: true, companyName: true, address: true },
        },
        business: {
          select: {
            id: true,
            name: true,
            address: true,
            phone: true,
            email: true,
            npwp: true,
            brandColor: true,
            logoUrl: true,
          },
        },
        items: {
          select: {
            itemName: true,
            description: true,
            quantity: true,
            unit: true,
            unitPrice: true,
            discountAmount: true,
            lineTotal: true,
          },
          orderBy: { sortOrder: "asc" },
        },
      },
    });

    if (!invoice) {
      throw new AppError("NOT_FOUND", "Tautan invoice tidak ditemukan.", 404);
    }

    const bankAccounts = await prisma.financialAccount.findMany({
      where: {
        businessId: invoice.business.id,
        showOnInvoice: true,
        isActive: true,
      },
      select: {
        name: true,
        bankName: true,
        accountNumber: true,
        accountHolder: true,
      },
      orderBy: { createdAt: "asc" },
    });

    const { business, ...rest } = invoice;
    const { id: _hiddenId, ...publicBusiness } = business;
    void _hiddenId;

    return NextResponse.json(
      {
        ok: true,
        data: {
          ...rest,
          business: publicBusiness,
          bankAccounts,
        },
      },
      {
        headers: {
          "X-Robots-Tag": "noindex, nofollow",
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
