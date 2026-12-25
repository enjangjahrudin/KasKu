import crypto from "node:crypto";
import { prisma } from "../../db";
import { writeAuditLog } from "../../lib/audit";
import type { BusinessContext } from "../../lib/auth";
import { parseDateOnly } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { dec, round2, subMoney, toMoneyString } from "../../lib/money";

export interface ParsedBankRow {
  txDate: string; // YYYY-MM-DD
  description: string;
  referenceNo: string | null;
  debit: string;  // uang keluar
  credit: string; // uang masuk
  balance: string | null;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeDate(raw: string): string | null {
  const s = raw.trim().replace(/^["']|["']$/g, "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const slash = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (slash) {
    const [, d, m, y] = slash;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return null;
}

function normalizeAmount(raw?: string): string {
  if (!raw) return "0.00";
  let s = raw.replace(/rp\.?|idr|\s/gi, "").trim();
  if (!s || s === "-") return "0.00";

  // Deteksi format Indonesia (1.500.000,50) vs internasional (1,500,000.50)
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot && lastComma >= s.length - 3) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma && lastDot >= s.length - 3) {
    s = s.replace(/,/g, "");
  } else {
    s = s.replace(/[.,]/g, "");
  }

  const num = Number(s);
  if (!Number.isFinite(num)) return "0.00";
  return toMoneyString(round2(Math.abs(num)));
}

/**
 * Pure parser CSV mutasi bank Indonesia / internasional (BCA/Mandiri/BRI/generik).
 * Konvensi: debit = uang keluar rekening, credit = uang masuk rekening.
 */
export function parseBankMutationCsv(csvText: string): ParsedBankRow[] {
  const cleaned = csvText.replace(/^\uFEFF/, "").trim();
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new AppError(
      "INVALID_CSV",
      "File CSV minimal berisi 1 baris header dan 1 baris transaksi.",
      400
    );
  }

  const headerLine = lines[0];
  const delimiter =
    headerLine.split(";").length > headerLine.split(",").length ? ";" : ",";
  const headers = splitCsvLine(headerLine, delimiter).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]/g, "")
  );

  const findIdx = (candidates: string[]) =>
    headers.findIndex((h) =>
      candidates.some((c) => (c.length <= 2 ? h === c : h.includes(c)))
    );

  const dateIdx = findIdx(["tanggal", "date", "tgl"]);
  const descIdx = findIdx(["keterangan", "deskripsi", "description", "uraian", "memo"]);
  const refIdx = findIdx(["ref", "nomor", "no"]);
  const debitIdx = findIdx(["debit", "debet", "keluar", "withdraw", "db"]);
  const creditIdx = findIdx(["kredit", "credit", "masuk", "deposit", "cr"]);
  const amountIdx = findIdx(["jumlah", "amount", "nominal", "mutasi"]);
  const typeIdx = findIdx(["tipe", "type", "drcr", "dbcr"]);
  const balIdx = findIdx(["saldo", "balance"]);

  if (dateIdx < 0 || descIdx < 0) {
    throw new AppError(
      "INVALID_CSV_HEADER",
      "Kolom header CSV wajib memuat 'Tanggal/Date' dan 'Keterangan/Description'.",
      400
    );
  }

  const rows: ParsedBankRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    const txDate = normalizeDate(cols[dateIdx] || "");
    if (!txDate) continue;

    let debit = "0.00";
    let credit = "0.00";

    if (debitIdx >= 0 || creditIdx >= 0) {
      debit = debitIdx >= 0 ? normalizeAmount(cols[debitIdx]) : "0.00";
      credit = creditIdx >= 0 ? normalizeAmount(cols[creditIdx]) : "0.00";
    } else if (amountIdx >= 0) {
      const amtRaw = cols[amountIdx] || "";
      const amtVal = normalizeAmount(amtRaw);
      const tVal = (typeIdx >= 0 ? cols[typeIdx] : "").toUpperCase();
      if (tVal.includes("DB") || tVal.includes("DEBIT") || amtRaw.trim().startsWith("-")) {
        debit = amtVal;
      } else {
        credit = amtVal;
      }
    }

    if (dec(debit).isZero() && dec(credit).isZero()) continue;

    rows.push({
      txDate,
      description: (cols[descIdx] || "Mutasi Bank").slice(0, 255),
      referenceNo: refIdx >= 0 && cols[refIdx] ? cols[refIdx].slice(0, 100) : null,
      debit,
      credit,
      balance: balIdx >= 0 && cols[balIdx] ? normalizeAmount(cols[balIdx]) : null,
    });
  }

  if (rows.length === 0) {
    throw new AppError(
      "EMPTY_CSV",
      "Tidak ada baris transaksi valid yang dapat dibaca dari CSV tersebut.",
      400
    );
  }

  return rows;
}

export async function importBankStatement(
  ctx: BusinessContext,
  input: { financialAccountId: string; csvText: string }
) {
  const wallet = await prisma.financialAccount.findFirst({
    where: { id: input.financialAccountId, businessId: ctx.business.id, isActive: true },
  });
  if (!wallet) {
    throw new AppError("NOT_FOUND", "Rekening kas/bank tidak ditemukan.", 404);
  }

  const parsed = parseBankMutationCsv(input.csvText);
  const batchId = `imp-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

  await prisma.bankStatementLine.createMany({
    data: parsed.map((row) => ({
      businessId: ctx.business.id,
      financialAccountId: wallet.id,
      importBatchId: batchId,
      txDate: parseDateOnly(row.txDate),
      description: row.description,
      referenceNo: row.referenceNo,
      debit: row.debit,
      credit: row.credit,
      balance: row.balance,
      matchStatus: "UNMATCHED",
    })),
  });

  await writeAuditLog(prisma, {
    businessId: ctx.business.id,
    userId: ctx.user.id,
    action: "BANK_STATEMENT_IMPORTED",
    entityType: "FinancialAccount",
    entityId: wallet.id,
    after: { batchId, importedCount: parsed.length },
  });

  return { batchId, importedCount: parsed.length };
}

export async function getReconciliationView(
  businessId: string,
  financialAccountId: string
) {
  const wallet = await prisma.financialAccount.findFirst({
    where: { id: financialAccountId, businessId, isActive: true },
  });
  if (!wallet) {
    throw new AppError("NOT_FOUND", "Rekening kas/bank tidak ditemukan.", 404);
  }

  const [ledgerAgg, statementLines, journalLines] = await Promise.all([
    prisma.journalLine.aggregate({
      where: {
        businessId,
        accountId: wallet.accountId,
        journalEntry: { status: "POSTED" },
      },
      _sum: { debit: true, credit: true },
    }),
    prisma.bankStatementLine.findMany({
      where: { businessId, financialAccountId: wallet.id },
      orderBy: [{ txDate: "desc" }, { createdAt: "desc" }],
      take: 200,
    }),
    prisma.journalLine.findMany({
      where: {
        businessId,
        accountId: wallet.accountId,
        journalEntry: { status: "POSTED" },
      },
      include: {
        journalEntry: {
          select: { entryNo: true, entryDate: true, memo: true, referenceType: true },
        },
      },
      orderBy: { journalEntry: { entryDate: "desc" } },
      take: 200,
    }),
  ]);

  const usedJournalLineIds = new Set(
    statementLines
      .filter((s) => s.matchStatus === "MATCHED" && s.matchedJournalLineId)
      .map((s) => s.matchedJournalLineId!)
  );

  const ledgerBalance = toMoneyString(
    subMoney(ledgerAgg._sum.debit ?? 0, ledgerAgg._sum.credit ?? 0)
  );

  // Petakan saran otomatis: mutasi bank credit (masuk) <-> journal debit (masuk), dan sebaliknya
  const enrichedStatements = statementLines.map((st) => {
    let suggestion: {
      journalLineId: string;
      entryNo: string;
      entryDate: string;
      memo: string;
      confidence: "HIGH" | "MEDIUM";
    } | null = null;

    if (st.matchStatus === "UNMATCHED") {
      const stIn = dec(st.credit.toString());
      const stOut = dec(st.debit.toString());
      const stTime = st.txDate.getTime();
      const threeDays = 3 * 24 * 60 * 60 * 1000;

      for (const jl of journalLines) {
        if (usedJournalLineIds.has(jl.id)) continue;
        const jlIn = dec(jl.debit.toString());
        const jlOut = dec(jl.credit.toString());
        const amountMatch =
          (stIn.greaterThan(0) && stIn.equals(jlIn)) ||
          (stOut.greaterThan(0) && stOut.equals(jlOut));
        if (!amountMatch) continue;

        const diffMs = Math.abs(jl.journalEntry.entryDate.getTime() - stTime);
        if (diffMs === 0) {
          suggestion = {
            journalLineId: jl.id,
            entryNo: jl.journalEntry.entryNo,
            entryDate: jl.journalEntry.entryDate.toISOString().slice(0, 10),
            memo: jl.description || jl.journalEntry.memo || jl.journalEntry.entryNo,
            confidence: "HIGH",
          };
          break;
        }
        if (diffMs <= threeDays && !suggestion) {
          suggestion = {
            journalLineId: jl.id,
            entryNo: jl.journalEntry.entryNo,
            entryDate: jl.journalEntry.entryDate.toISOString().slice(0, 10),
            memo: jl.description || jl.journalEntry.memo || jl.journalEntry.entryNo,
            confidence: "MEDIUM",
          };
        }
      }
    }

    return {
      ...st,
      txDate: st.txDate.toISOString().slice(0, 10),
      debit: st.debit.toString(),
      credit: st.credit.toString(),
      balance: st.balance ? st.balance.toString() : null,
      suggestion,
    };
  });

  const candidates = journalLines
    .filter((jl) => !usedJournalLineIds.has(jl.id))
    .map((jl) => ({
      id: jl.id,
      entryNo: jl.journalEntry.entryNo,
      entryDate: jl.journalEntry.entryDate.toISOString().slice(0, 10),
      memo: jl.description || jl.journalEntry.memo || jl.journalEntry.entryNo,
      debit: jl.debit.toString(),
      credit: jl.credit.toString(),
    }));

  return {
    wallet: { id: wallet.id, name: wallet.name, accountNumber: wallet.accountNumber },
    ledgerBalance,
    counts: {
      total: statementLines.length,
      matched: statementLines.filter((s) => s.matchStatus === "MATCHED").length,
      unmatched: statementLines.filter((s) => s.matchStatus === "UNMATCHED").length,
      ignored: statementLines.filter((s) => s.matchStatus === "IGNORED").length,
    },
    statements: enrichedStatements,
    candidates,
  };
}

export async function matchBankStatementLine(
  ctx: BusinessContext,
  statementLineId: string,
  journalLineId: string
) {
  const [st, jl] = await Promise.all([
    prisma.bankStatementLine.findFirst({
      where: { id: statementLineId, businessId: ctx.business.id },
    }),
    prisma.journalLine.findFirst({
      where: { id: journalLineId, businessId: ctx.business.id },
    }),
  ]);
  if (!st) throw new AppError("NOT_FOUND", "Baris mutasi bank tidak ditemukan.", 404);
  if (!jl) throw new AppError("NOT_FOUND", "Baris jurnal tidak ditemukan.", 404);

  return prisma.bankStatementLine.update({
    where: { id: st.id },
    data: {
      matchStatus: "MATCHED",
      matchedJournalLineId: jl.id,
      matchedAt: new Date(),
    },
  });
}

export async function setBankLineStatus(
  ctx: BusinessContext,
  statementLineId: string,
  status: "IGNORED" | "UNMATCHED"
) {
  const st = await prisma.bankStatementLine.findFirst({
    where: { id: statementLineId, businessId: ctx.business.id },
  });
  if (!st) throw new AppError("NOT_FOUND", "Baris mutasi bank tidak ditemukan.", 404);

  return prisma.bankStatementLine.update({
    where: { id: st.id },
    data: {
      matchStatus: status,
      matchedJournalLineId: status === "UNMATCHED" ? null : st.matchedJournalLineId,
      matchedAt: status === "UNMATCHED" ? null : st.matchedAt,
    },
  });
}
