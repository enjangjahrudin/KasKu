import { z } from "zod";

export const SUPPORTED_CURRENCIES = ["IDR", "USD", "SGD", "EUR", "MYR", "JPY"] as const;

export const createCurrencyRateSchema = z.object({
  fromCurrency: z.string().trim().toUpperCase().length(3, "Kode mata uang 3 huruf"),
  toCurrency: z.string().trim().toUpperCase().length(3, "Kode mata uang 3 huruf").default("IDR"),
  rate: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => /^\d+(\.\d{1,6})?$/.test(v) && Number(v) > 0, {
      message: "Kurs harus lebih besar dari 0 (maks. 6 desimal)",
    }),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
});

export const createApiKeySchema = z.object({
  name: z.string().trim().min(2, "Nama API key minimal 2 karakter").max(100),
  scopes: z.array(z.string().min(1)).default(["invoices:read", "invoices:write", "contacts:read"]),
});

export const createWebhookSchema = z.object({
  url: z
    .string()
    .trim()
    .url("URL webhook tidak valid")
    .refine((u) => u.startsWith("https://") || u.startsWith("http://"), {
      message: "URL webhook harus diawali http:// atau https://",
    }),
  events: z.array(z.string().min(1)).min(1, "Pilih minimal 1 event"),
});

export const updateTenantPlanSchema = z.object({
  planCode: z.enum(["FREE", "PRO", "ENTERPRISE"]),
});

export type CreateCurrencyRateInput = z.infer<typeof createCurrencyRateSchema>;
export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;
export type CreateWebhookInput = z.infer<typeof createWebhookSchema>;
