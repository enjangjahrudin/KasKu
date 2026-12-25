import crypto from "node:crypto";
import type { DbClient } from "../db";

export type DocumentNumberType =
  | "INVOICE"
  | "QUOTATION"
  | "PAYMENT"
  | "EXPENSE"
  | "CASH_TX"
  | "JOURNAL"
  | "PURCHASE_ORDER"
  | "DELIVERY_NOTE";

const DEFAULT_PATTERNS: Record<DocumentNumberType, string> = {
  INVOICE: "INV/{YYYY}/{MM}/{SEQ:4}",
  QUOTATION: "QTN/{YYYY}/{MM}/{SEQ:4}",
  PAYMENT: "PAY/{YYYY}/{MM}/{SEQ:4}",
  EXPENSE: "EXP/{YYYY}/{MM}/{SEQ:4}",
  CASH_TX: "CSH/{YYYY}/{MM}/{SEQ:4}",
  JOURNAL: "JRN/{YYYY}/{MM}/{SEQ:4}",
  PURCHASE_ORDER: "PO/{YYYY}/{MM}/{SEQ:4}",
  DELIVERY_NOTE: "SJ/{YYYY}/{MM}/{SEQ:4}",
};

function renderPattern(pattern: string, date: Date, seq: number): string {
  const yyyy = String(date.getUTCFullYear());
  const yy = yyyy.slice(-2);
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");

  return pattern
    .replaceAll("{YYYY}", yyyy)
    .replaceAll("{YY}", yy)
    .replaceAll("{MM}", mm)
    .replace(/\{SEQ:(\d+)\}/g, (_, digits: string) =>
      String(seq).padStart(Number(digits), "0")
    )
    .replaceAll("{SEQ}", String(seq));
}

/**
 * Penomoran dokumen berurutan tanpa celah (gap-free) menggunakan row lock PostgreSQL.
 * WAJIB dipanggil di dalam `prisma.$transaction`.
 */
export async function generateDocumentNumber(
  tx: DbClient,
  businessId: string,
  docType: DocumentNumberType,
  date: Date,
  customPattern?: string
): Promise<string> {
  const yyyy = String(date.getUTCFullYear());
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const periodKey = `${yyyy}-${mm}`;
  const defaultPattern = customPattern ?? DEFAULT_PATTERNS[docType];

  // Pastikan baris sequence tersedia secara aman pada kondisi race condition
  await tx.$executeRaw`
    INSERT INTO number_sequences (id, business_id, doc_type, period_key, prefix_pattern, last_number)
    VALUES (${crypto.randomUUID()}::uuid, ${businessId}::uuid, ${docType}, ${periodKey}, ${defaultPattern}, 0)
    ON CONFLICT (business_id, doc_type, period_key) DO NOTHING
  `;

  // Kunci baris sequence hingga transaksi selesai
  const rows = await tx.$queryRaw<
    Array<{ id: string; last_number: number; prefix_pattern: string }>
  >`
    SELECT id, last_number, prefix_pattern
    FROM number_sequences
    WHERE business_id = ${businessId}::uuid
      AND doc_type = ${docType}
      AND period_key = ${periodKey}
    FOR UPDATE
  `;

  const row = rows[0];
  const nextSeq = row.last_number + 1;

  await tx.$executeRaw`
    UPDATE number_sequences
    SET last_number = ${nextSeq}
    WHERE id = ${row.id}::uuid
  `;

  return renderPattern(row.prefix_pattern, date, nextSeq);
}
