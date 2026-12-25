import { z } from "zod";

export const businessTypeSchema = z.enum([
  "SERVICE",
  "TRADING",
  "FNB",
  "PROJECT",
  "MICRO",
]);

const decimalStringSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim().replace(/\s+/g, ""))
  .refine((v) => v === "" || /^\d+(\.\d{1,2})?$/.test(v), {
    message: "Nominal harus berupa angka positif maksimal 2 desimal",
  })
  .transform((v) => (v === "" ? "0.00" : v));

export const createBusinessSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama usaha minimal 2 karakter")
    .max(150, "Nama usaha terlalu panjang"),
  businessType: businessTypeSchema,
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  email: z
    .string()
    .trim()
    .email("Format email tidak valid")
    .optional()
    .or(z.literal("")),
  address: z.string().trim().max(500).optional().or(z.literal("")),
  brandColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Warna harus format hex seperti #0F766E")
    .optional(),
  openingCashName: z.string().trim().max(100).optional().or(z.literal("")),
  openingCashBalance: decimalStringSchema.optional(),
  openingBankName: z.string().trim().max(80).optional().or(z.literal("")),
  openingBankAccountNumber: z
    .string()
    .trim()
    .max(50)
    .optional()
    .or(z.literal("")),
  openingBankAccountHolder: z
    .string()
    .trim()
    .max(120)
    .optional()
    .or(z.literal("")),
  openingBankBalance: decimalStringSchema.optional(),
});

export const switchBusinessSchema = z.object({
  businessId: z.string().uuid("ID bisnis tidak valid"),
});

export type CreateBusinessInput = z.infer<typeof createBusinessSchema>;
export type SwitchBusinessInput = z.infer<typeof switchBusinessSchema>;
