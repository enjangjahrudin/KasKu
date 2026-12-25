import { z } from "zod";
import { invoiceItemInputSchema } from "./invoices";

const nonNegDecimalSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim().replace(/\s+/g, ""))
  .refine((v) => v === "" || /^\d+(\.\d{1,2})?$/.test(v), {
    message: "Nominal harus angka positif maksimal 2 desimal",
  })
  .transform((v) => (v === "" ? "0.00" : v));

export const createManualJournalSchema = z.object({
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
  memo: z.string().trim().min(2, "Keterangan jurnal wajib diisi").max(500),
  costCenterId: z.string().uuid().optional().nullable().or(z.literal("")),
  lines: z
    .array(
      z.object({
        accountId: z.string().uuid("Akun wajib dipilih"),
        debit: nonNegDecimalSchema.default("0.00"),
        credit: nonNegDecimalSchema.default("0.00"),
        description: z.string().trim().max(255).optional().or(z.literal("")),
      })
    )
    .min(2, "Jurnal manual minimal memiliki 2 baris (debit & kredit)"),
});

export const inviteMemberSchema = z.object({
  email: z.string().trim().email("Format email tidak valid").max(255),
  fullName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter").max(150),
  role: z.enum(["OWNER", "FINANCE", "STAFF", "VIEWER"]),
  password: z
    .string()
    .min(8, "Password minimal 8 karakter")
    .max(128)
    .optional()
    .or(z.literal("")),
});

export const updateMemberSchema = z.object({
  role: z.enum(["OWNER", "FINANCE", "STAFF", "VIEWER"]),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

export const createRecurringInvoiceSchema = z
  .object({
    title: z.string().trim().min(2, "Judul jadwal wajib diisi").max(150),
    contactId: z.string().uuid("Pelanggan wajib dipilih"),
    costCenterId: z.string().uuid().optional().nullable().or(z.literal("")),
    frequency: z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]),
    nextRunDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD")
      .optional()
      .nullable()
      .or(z.literal("")),
    autoIssue: z.boolean().default(true),
    paymentTermDays: z.coerce.number().int().min(0).max(365).default(14),
    discountType: z.enum(["FIXED", "PERCENT"]).optional().nullable(),
    discountValue: nonNegDecimalSchema.default("0.00"),
    shippingAmount: nonNegDecimalSchema.default("0.00"),
    notes: z.string().trim().max(1000).optional().or(z.literal("")),
    terms: z.string().trim().max(1000).optional().or(z.literal("")),
    items: z
      .array(invoiceItemInputSchema)
      .min(1, "Minimal harus terdapat 1 baris item"),
  })
  .superRefine((data, ctx) => {
    if (data.endDate && data.endDate < data.nextRunDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "Tanggal selesai tidak boleh sebelum tanggal mulai berikutnya.",
      });
    }
  });

export const updateRecurringSchema = z.object({
  isActive: z.boolean(),
});

export type CreateManualJournalInput = z.infer<typeof createManualJournalSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
export type CreateRecurringInvoiceInput = z.infer<typeof createRecurringInvoiceSchema>;
