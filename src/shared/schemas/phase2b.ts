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

export const stockAdjustmentSchema = z.object({
  productId: z.string().uuid("Produk wajib dipilih"),
  movementDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
  type: z.enum(["ADJUSTMENT_IN", "ADJUSTMENT_OUT"]),
  quantity: positiveQtySchema,
  unitCost: nonNegDecimalSchema.default("0.00"),
  notes: z.string().trim().min(2, "Catatan penyesuaian wajib diisi").max(500),
});

export const createPurchaseOrderSchema = z.object({
  contactId: z.string().uuid("Supplier wajib dipilih"),
  costCenterId: z.string().uuid().optional().nullable().or(z.literal("")),
  orderDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
  expectedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD")
    .optional()
    .nullable()
    .or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  items: z
    .array(
      z.object({
        productId: z.string().uuid().optional().nullable().or(z.literal("")),
        itemName: z.string().trim().min(1, "Nama item wajib diisi").max(150),
        description: z.string().trim().max(500).optional().or(z.literal("")),
        quantity: positiveQtySchema,
        unit: z.string().trim().min(1).max(30).default("pcs"),
        unitPrice: nonNegDecimalSchema,
        taxRateId: z.string().uuid().optional().nullable().or(z.literal("")),
      })
    )
    .min(1, "Minimal harus terdapat 1 baris item"),
});

export const createDeliveryNoteSchema = z.object({
  invoiceId: z.string().uuid().optional().nullable().or(z.literal("")),
  contactId: z.string().uuid("Pelanggan wajib dipilih"),
  deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
  driverName: z.string().trim().max(100).optional().or(z.literal("")),
  vehicleNo: z.string().trim().max(40).optional().or(z.literal("")),
  shippingAddress: z.string().trim().max(500).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
  items: z
    .array(
      z.object({
        productId: z.string().uuid().optional().nullable().or(z.literal("")),
        itemName: z.string().trim().min(1, "Nama item wajib diisi").max(150),
        quantity: positiveQtySchema,
        unit: z.string().trim().min(1).max(30).default("pcs"),
        notes: z.string().trim().max(255).optional().or(z.literal("")),
      })
    )
    .min(1, "Minimal harus terdapat 1 barang"),
});

export const importBankStatementSchema = z.object({
  financialAccountId: z.string().uuid("Rekening bank wajib dipilih"),
  csvText: z.string().trim().min(5, "Isi CSV mutasi bank tidak boleh kosong"),
});

export const matchBankLineSchema = z.object({
  journalLineId: z.string().uuid("Baris jurnal wajib dipilih"),
});

export const updateBankLineStatusSchema = z.object({
  status: z.enum(["IGNORED", "UNMATCHED"]),
});

export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;
export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderSchema>;
export type CreateDeliveryNoteInput = z.infer<typeof createDeliveryNoteSchema>;
