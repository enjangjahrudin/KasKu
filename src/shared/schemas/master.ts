import { z } from "zod";

export function normalizeIndoPhone(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

const decimalNonNegSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim().replace(/\s+/g, ""))
  .refine((v) => v === "" || /^\d+(\.\d{1,2})?$/.test(v), {
    message: "Nominal harus berupa angka positif maksimal 2 desimal",
  })
  .transform((v) => (v === "" ? "0.00" : v));

export const contactSchema = z.object({
  type: z.enum(["CUSTOMER", "SUPPLIER", "BOTH"]),
  name: z.string().trim().min(1, "Nama kontak wajib diisi").max(150),
  companyName: z.string().trim().max(150).optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  email: z
    .string()
    .trim()
    .email("Format email tidak valid")
    .optional()
    .or(z.literal("")),
  address: z.string().trim().max(500).optional().or(z.literal("")),
  npwp: z.string().trim().max(30).optional().or(z.literal("")),
  paymentTermDays: z.coerce.number().int().min(0).max(365).default(14),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export const productSchema = z.object({
  type: z.enum(["SERVICE", "GOODS"]),
  sku: z.string().trim().max(50).optional().or(z.literal("")),
  name: z.string().trim().min(1, "Nama produk/jasa wajib diisi").max(150),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  unit: z.string().trim().min(1).max(30).default("pcs"),
  sellPrice: decimalNonNegSchema,
  buyPrice: decimalNonNegSchema.default("0.00"),
  trackInventory: z.boolean().default(false),
  defaultTaxRateId: z.string().uuid().optional().nullable().or(z.literal("")),
});

export const financialAccountSchema = z.object({
  walletType: z.enum(["CASH", "BANK", "EWALLET", "GATEWAY_SETTLEMENT"]),
  name: z.string().trim().min(2, "Nama akun wajib diisi").max(100),
  bankName: z.string().trim().max(80).optional().or(z.literal("")),
  accountNumber: z.string().trim().max(50).optional().or(z.literal("")),
  accountHolder: z.string().trim().max(120).optional().or(z.literal("")),
  openingBalance: decimalNonNegSchema.optional(),
  showOnInvoice: z.boolean().default(false),
});

export const taxRateSchema = z.object({
  name: z.string().trim().min(2, "Nama pajak wajib diisi").max(60),
  rate: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0 && Number(v) <= 100, {
      message: "Tarif pajak harus di antara 0.01% hingga 100%",
    }),
  taxType: z.enum(["ADDITIVE", "WITHHOLDING"]),
  isDefault: z.boolean().default(false),
});

export const costCenterSchema = z.object({
  type: z.enum(["PROJECT", "BRANCH", "DEPARTMENT"]),
  code: z.string().trim().min(1, "Kode wajib diisi").max(30),
  name: z.string().trim().min(2, "Nama wajib diisi").max(120),
  budgetAmount: decimalNonNegSchema.optional(),
});

export const updateBusinessSettingsSchema = z.object({
  name: z.string().trim().min(2, "Nama usaha minimal 2 karakter").max(150),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  email: z
    .string()
    .trim()
    .email("Format email tidak valid")
    .optional()
    .or(z.literal("")),
  address: z.string().trim().max(500).optional().or(z.literal("")),
  npwp: z.string().trim().max(30).optional().or(z.literal("")),
  brandColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Format warna harus hex, misal #0F766E")
    .optional(),
  logoUrl: z.string().trim().max(500).optional().nullable().or(z.literal("")),
  signatureUrl: z.string().trim().max(500).optional().nullable().or(z.literal("")),
  lockDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD")
    .optional()
    .nullable()
    .or(z.literal("")),
  invoiceFooterNote: z.string().trim().max(500).optional().or(z.literal("")),
  defaultPaymentTermsDays: z.coerce.number().int().min(0).max(365).optional(),
});

export const voidReasonSchema = z.object({
  reason: z.string().trim().min(3, "Alasan pembatalan minimal 3 karakter").max(300),
});

export type ContactInput = z.infer<typeof contactSchema>;
export type ProductInput = z.infer<typeof productSchema>;
export type FinancialAccountInput = z.infer<typeof financialAccountSchema>;
export type TaxRateInput = z.infer<typeof taxRateSchema>;
export type CostCenterInput = z.infer<typeof costCenterSchema>;
export type UpdateBusinessSettingsInput = z.infer<typeof updateBusinessSettingsSchema>;
