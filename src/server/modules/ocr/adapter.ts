import { appConfig } from "../../config/env";
import { round2, toMoneyString } from "../../lib/money";

export interface ReceiptDraftResult {
  vendor: string;
  expenseDate: string | null; // YYYY-MM-DD
  amount: string | null;
  categoryHint: string | null;
  description: string;
  source: "GEMINI_AI" | "SMART_PARSER";
}

function detectCategoryHint(text: string): string | null {
  const lower = text.toLowerCase();
  if (/(listrik|pln|pdam|wifi|internet|indihome|biznet|telkom)/.test(lower)) {
    return "Listrik, Air & Internet";
  }
  if (/(bensin|pertamina|shell|grab|gojek|tol|parkir|ongkir|jne|j&t|sicepat)/.test(lower)) {
    return "Transportasi & Operasional";
  }
  if (/(iklan|meta ads|google ads|tiktok ads|promo|marketing)/.test(lower)) {
    return "Pemasaran & Iklan";
  }
  if (/(kertas|tinta|atk|pulpen|software|saas|hosting|domain|google workspace)/.test(lower)) {
    return "Perlengkapan Kantor & Software";
  }
  if (/(sewa|rent|kontrak kantor)/.test(lower)) {
    return "Sewa Tempat";
  }
  if (/(gaji|honor|upah|thr)/.test(lower)) {
    return "Gaji & Tunjangan";
  }
  return null;
}

function parseIndoMoney(raw: string): number | null {
  let s = raw.replace(/rp\.?|idr|\s/gi, "").trim();
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot && lastComma >= s.length - 3) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma && lastDot >= s.length - 3) {
    s = s.replace(/,/g, "");
  } else {
    s = s.replace(/[.,]/g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Deterministic smart text extractor (fallback aman saat GEMINI_API_KEY belum diisi).
 */
export function parseReceiptTextFallback(rawText: string): ReceiptDraftResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const vendor = lines[0]?.slice(0, 80) || "Struk Pengeluaran";

  // Cari tanggal YYYY-MM-DD atau DD/MM/YYYY
  let expenseDate: string | null = null;
  const isoMatch = rawText.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  const dmyMatch = rawText.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
  if (isoMatch) {
    expenseDate = isoMatch[0];
  } else if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    expenseDate = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // Cari nominal pada baris berlabel TOTAL terlebih dahulu, jika tidak ada ambil angka Rp terbesar
  let bestAmount: number | null = null;
  for (const ln of lines) {
    if (/(grand\s*total|total\s*bayar|total|jumlah)/i.test(ln)) {
      const m = ln.match(/(?:rp\.?\s*)?[\d.,]{3,}/gi);
      if (m) {
        const val = parseIndoMoney(m[m.length - 1]);
        if (val !== null) {
          bestAmount = val;
          break;
        }
      }
    }
  }

  if (bestAmount === null) {
    const moneyMatches = rawText.match(/rp\.?\s*[\d.,]+/gi) || [];
    for (const m of moneyMatches) {
      const val = parseIndoMoney(m);
      if (val !== null && (bestAmount === null || val > bestAmount)) {
        bestAmount = val;
      }
    }
  }

  const categoryHint = detectCategoryHint(rawText);

  return {
    vendor,
    expenseDate,
    amount: bestAmount !== null ? toMoneyString(round2(bestAmount)) : null,
    categoryHint,
    description: `Pembelian di ${vendor}`.slice(0, 200),
    source: "SMART_PARSER",
  };
}

export async function extractReceiptDraft(params: {
  imageBuffer?: Buffer;
  mimeType?: string;
  rawText?: string;
}): Promise<ReceiptDraftResult> {
  if (appConfig.geminiApiKey && params.imageBuffer && params.mimeType) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${appConfig.geminiApiKey}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: 'Ekstrak data struk belanja Indonesia ini ke JSON saja tanpa markdown dengan kunci: {"vendor": string, "expenseDate": "YYYY-MM-DD"|null, "amount": string|null, "categoryHint": string|null, "description": string}. Gunakan angka polos untuk amount tanpa Rp atau titik ribuan.',
                },
                {
                  inline_data: {
                    mime_type: params.mimeType,
                    data: params.imageBuffer.toString("base64"),
                  },
                },
              ],
            },
          ],
        }),
      });

      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const raw = json.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const cleaned = raw.replace(/```json|```/g, "").trim();
        const parsed = JSON.parse(cleaned) as Partial<ReceiptDraftResult>;
        return {
          vendor: parsed.vendor || "Struk",
          expenseDate: parsed.expenseDate || null,
          amount: parsed.amount ? toMoneyString(round2(parsed.amount)) : null,
          categoryHint: parsed.categoryHint || detectCategoryHint(parsed.description || ""),
          description: parsed.description || `Pembelian di ${parsed.vendor || "Toko"}`,
          source: "GEMINI_AI",
        };
      }
    } catch {
      // Fallback gracefully ke smart text parser
    }
  }

  return parseReceiptTextFallback(params.rawText || "");
}
