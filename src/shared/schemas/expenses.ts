import { z } from "zod";

const positiveDecimalSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim().replace(/\s+/g, ""))
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0, {
    message: "Nominal biaya harus lebih besar dari 0 (maksimal 2 desimal)",
  });

export const createExpenseSchema = z
  .object({
    expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
    dueDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD")
      .optional()
      .nullable()
      .or(z.literal("")),
    contactId: z.string().uuid().optional().nullable().or(z.literal("")),
    expenseAccountId: z.string().uuid("Kategori beban wajib dipilih"),
    financialAccountId: z.string().uuid().optional().nullable().or(z.literal("")),
    costCenterId: z.string().uuid().optional().nullable().or(z.literal("")),
    taxRateId: z.string().uuid().optional().nullable().or(z.literal("")),
    amount: positiveDecimalSchema,
    paymentStatus: z.enum(["PAID", "UNPAID"]),
    description: z.string().trim().min(2, "Keterangan biaya wajib diisi").max(255),
    receiptUrl: z.string().trim().max(500).optional().nullable().or(z.literal("")),
  })
  .superRefine((data, ctx) => {
    if (data.paymentStatus === "PAID" && !data.financialAccountId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["financialAccountId"],
        message: "Pilih akun kas/bank yang digunakan untuk membayar biaya.",
      });
    }
  });

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
