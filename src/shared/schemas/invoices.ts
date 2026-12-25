import { z } from "zod";

const nonNegDecimalSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim().replace(/\s+/g, ""))
  .refine((v) => v === "" || /^\d+(\.\d{1,2})?$/.test(v), {
    message: "Nominal harus angka positif maksimal 2 desimal",
  })
  .transform((v) => (v === "" ? "0.00" : v));

const positiveQtySchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim().replace(/\s+/g, ""))
  .refine((v) => /^\d+(\.\d{1,4})?$/.test(v) && Number(v) > 0, {
    message: "Kuantitas harus lebih besar dari 0",
  });

const positiveDecimalSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim().replace(/\s+/g, ""))
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0, {
    message: "Nominal harus lebih besar dari 0",
  });

export const invoiceItemInputSchema = z.object({
  productId: z.string().uuid().optional().nullable().or(z.literal("")),
  itemName: z.string().trim().min(1, "Nama item wajib diisi").max(150),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  quantity: positiveQtySchema,
  unit: z.string().trim().min(1).max(30).default("pcs"),
  unitPrice: nonNegDecimalSchema,
  discountAmount: nonNegDecimalSchema.default("0.00"),
  taxRateId: z.string().uuid().optional().nullable().or(z.literal("")),
  incomeAccountId: z.string().uuid().optional().nullable().or(z.literal("")),
});

export const createInvoiceSchema = z
  .object({
    docType: z.enum(["INVOICE", "QUOTATION"]).default("INVOICE"),
    contactId: z.string().uuid("Pelanggan wajib dipilih"),
    costCenterId: z.string().uuid().optional().nullable().or(z.literal("")),
    issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
    currency: z.string().trim().toUpperCase().length(3).optional(),
    exchangeRate: z
      .union([z.string(), z.number()])
      .transform((v) => String(v).trim())
      .refine((v) => v === "" || (/^\d+(\.\d{1,6})?$/.test(v) && Number(v) > 0), {
        message: "Kurs harus lebih besar dari 0",
      })
      .transform((v) => (v === "" ? "1.000000" : v))
      .optional(),
    discountType: z.enum(["FIXED", "PERCENT"]).optional().nullable(),
    discountValue: nonNegDecimalSchema.default("0.00"),
    shippingAmount: nonNegDecimalSchema.default("0.00"),
    notes: z.string().trim().max(1000).optional().or(z.literal("")),
    terms: z.string().trim().max(1000).optional().or(z.literal("")),
    items: z
      .array(invoiceItemInputSchema)
      .min(1, "Minimal harus terdapat 1 baris item"),
    issueImmediately: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.dueDate < data.issueDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dueDate"],
        message: "Tanggal jatuh tempo tidak boleh sebelum tanggal terbit.",
      });
    }
  });

export const createPaymentSchema = z.object({
  direction: z.enum(["IN", "OUT"]),
  contactId: z.string().uuid().optional().nullable().or(z.literal("")),
  financialAccountId: z.string().uuid("Rekening kas/bank wajib dipilih"),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
  amount: positiveDecimalSchema,
  withholdingTaxAmount: nonNegDecimalSchema.default("0.00"),
  withholdingAccountId: z.string().uuid().optional().nullable().or(z.literal("")),
  method: z
    .enum([
      "CASH",
      "BANK_TRANSFER",
      "QRIS",
      "VIRTUAL_ACCOUNT",
      "EWALLET",
      "CREDIT_CARD",
      "OTHER",
    ])
    .default("BANK_TRANSFER"),
  referenceNo: z.string().trim().max(100).optional().or(z.literal("")),
  proofUrl: z.string().trim().max(500).optional().nullable().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
  idempotencyKey: z.string().trim().max(100).optional(),
  allocations: z
    .array(
      z.object({
        invoiceId: z.string().uuid().optional().nullable(),
        expenseId: z.string().uuid().optional().nullable(),
        allocatedAmount: positiveDecimalSchema,
      })
    )
    .min(1, "Minimal 1 alokasi tagihan wajib diisi"),
});

export type InvoiceItemInput = z.infer<typeof invoiceItemInputSchema>;
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
