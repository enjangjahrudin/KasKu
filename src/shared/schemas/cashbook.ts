import { z } from "zod";

const positiveDecimalSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim().replace(/\s+/g, ""))
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0, {
    message: "Nominal harus lebih besar dari 0 (maksimal 2 desimal)",
  });

export const createCashTxSchema = z
  .object({
    txType: z.enum(["CASH_IN", "CASH_OUT", "TRANSFER"]),
    txDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
    fromFinancialAccountId: z.string().uuid().optional().nullable().or(z.literal("")),
    toFinancialAccountId: z.string().uuid().optional().nullable().or(z.literal("")),
    counterpartAccountId: z.string().uuid().optional().nullable().or(z.literal("")),
    contactId: z.string().uuid().optional().nullable().or(z.literal("")),
    costCenterId: z.string().uuid().optional().nullable().or(z.literal("")),
    amount: positiveDecimalSchema,
    description: z.string().trim().min(2, "Keterangan wajib diisi").max(255),
    receiptUrl: z.string().trim().max(500).optional().nullable().or(z.literal("")),
  })
  .superRefine((data, ctx) => {
    if (data.txType === "CASH_IN") {
      if (!data.toFinancialAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["toFinancialAccountId"],
          message: "Rekening tujuan wajib dipilih untuk kas masuk.",
        });
      }
      if (!data.counterpartAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["counterpartAccountId"],
          message: "Kategori/akun sumber dana wajib dipilih.",
        });
      }
    } else if (data.txType === "CASH_OUT") {
      if (!data.fromFinancialAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fromFinancialAccountId"],
          message: "Rekening asal wajib dipilih untuk kas keluar.",
        });
      }
      if (!data.counterpartAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["counterpartAccountId"],
          message: "Kategori/akun pengeluaran wajib dipilih.",
        });
      }
    } else if (data.txType === "TRANSFER") {
      if (!data.fromFinancialAccountId || !data.toFinancialAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["toFinancialAccountId"],
          message: "Rekening asal dan tujuan wajib dipilih untuk transfer.",
        });
      } else if (data.fromFinancialAccountId === data.toFinancialAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["toFinancialAccountId"],
          message: "Rekening tujuan tidak boleh sama dengan rekening asal.",
        });
      }
    }
  });

export type CreateCashTxInput = z.infer<typeof createCashTxSchema>;
