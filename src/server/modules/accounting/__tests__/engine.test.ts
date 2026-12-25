import { describe, expect, it, vi } from "vitest";
import type { DbClient } from "@/server/db";
import { postJournalEntry, voidJournalEntry } from "../engine";

function createMockTx(options?: {
  lockDate?: Date | null;
  existingEntry?: {
    id: string;
    businessId: string;
    entryNo: string;
    entryDate: Date;
    status: "POSTED" | "VOID" | "DRAFT";
    costCenterId: string | null;
    lines: Array<{
      accountId: string;
      contactId: string | null;
      debit: { toString(): string };
      credit: { toString(): string };
      description: string | null;
    }>;
  } | null;
}) {
  let seq = 0;
  const createdEntries: Array<Record<string, unknown>> = [];
  const auditLogs: Array<Record<string, unknown>> = [];

  const tx = {
    business: {
      findUnique: vi.fn().mockResolvedValue({
        lockDate: options?.lockDate ?? null,
      }),
    },
    $executeRaw: vi.fn().mockResolvedValue(1),
    $queryRaw: vi.fn().mockImplementation(async () => {
      return [
        {
          id: "seq-1",
          last_number: seq++,
          prefix_pattern: "JRN/{YYYY}/{MM}/{SEQ:4}",
        },
      ];
    }),
    journalEntry: {
      create: vi.fn().mockImplementation(async ({ data }) => {
        const record = { id: `jrn-${createdEntries.length + 1}`, ...data };
        createdEntries.push(record);
        return record;
      }),
      findFirst: vi.fn().mockResolvedValue(options?.existingEntry ?? null),
      update: vi.fn().mockImplementation(async ({ where, data }) => ({
        ...options?.existingEntry,
        id: where.id,
        ...data,
      })),
    },
    auditLog: {
      create: vi.fn().mockImplementation(async ({ data }) => {
        auditLogs.push(data);
        return data;
      }),
    },
  };

  return {
    tx: tx as unknown as DbClient,
    createdEntries,
    auditLogs,
    spies: tx,
  };
}

describe("double-entry accounting engine", () => {
  it("posts a balanced journal entry with generated sequence number", async () => {
    const { tx, createdEntries } = createMockTx();

    const entry = await postJournalEntry(tx, {
      businessId: "biz-1",
      entryDate: new Date("2026-12-24T00:00:00.000Z"),
      referenceType: "INVOICE",
      referenceId: "inv-1",
      memo: "Terbit INV/2026/12/0001",
      lines: [
        { accountId: "acc-ar", debit: "1110000" },
        { accountId: "acc-rev", credit: "1000000" },
        { accountId: "acc-ppn", credit: "110000" },
      ],
    });

    expect(entry.entryNo).toBe("JRN/2026/12/0001");
    expect(entry.status).toBe("POSTED");
    expect(entry.totalDebit).toBe("1110000.00");
    expect(entry.totalCredit).toBe("1110000.00");
    expect(createdEntries).toHaveLength(1);
  });

  it("blocks posting on or before lock_date", async () => {
    const { tx } = createMockTx({
      lockDate: new Date("2026-12-31T00:00:00.000Z"),
    });

    await expect(
      postJournalEntry(tx, {
        businessId: "biz-1",
        entryDate: new Date("2026-12-20T00:00:00.000Z"),
        referenceType: "CASH_TX",
        lines: [
          { accountId: "acc-cash", debit: "100000" },
          { accountId: "acc-rev", credit: "100000" },
        ],
      })
    ).rejects.toThrow(/dikunci/i);
  });

  it("reverses debit and credit accurately on void and records an audit log", async () => {
    const original = {
      id: "jrn-orig",
      businessId: "biz-1",
      entryNo: "JRN/2026/12/0001",
      entryDate: new Date("2026-12-24T00:00:00.000Z"),
      status: "POSTED" as const,
      costCenterId: null,
      lines: [
        {
          accountId: "acc-ar",
          contactId: "c-1",
          debit: "1110000.00",
          credit: "0.00",
          description: "Piutang",
        },
        {
          accountId: "acc-rev",
          contactId: null,
          debit: "0.00",
          credit: "1110000.00",
          description: "Pendapatan",
        },
      ],
    };

    const { tx, auditLogs, spies } = createMockTx({ existingEntry: original });

    const { voidedOriginal, reversalEntry } = await voidJournalEntry(tx, {
      businessId: "biz-1",
      journalEntryId: "jrn-orig",
      userId: "user-1",
      reason: "Salah input nominal",
    });

    expect(spies.journalEntry.update).toHaveBeenCalledWith({
      where: { id: "jrn-orig" },
      data: { status: "VOID" },
    });
    expect(voidedOriginal.status).toBe("VOID");
    expect(reversalEntry.referenceType).toBe("REVERSAL");
    expect(reversalEntry.reversedEntryId).toBe("jrn-orig");
    expect(reversalEntry.lines.create).toEqual([
      expect.objectContaining({
        accountId: "acc-ar",
        debit: "0.00",
        credit: "1110000.00",
      }),
      expect.objectContaining({
        accountId: "acc-rev",
        debit: "1110000.00",
        credit: "0.00",
      }),
    ]);
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe("JOURNAL_VOIDED");
  });

  it("prevents voiding an already VOID journal entry", async () => {
    const { tx } = createMockTx({
      existingEntry: {
        id: "jrn-voided",
        businessId: "biz-1",
        entryNo: "JRN/2026/12/0002",
        entryDate: new Date("2026-12-24T00:00:00.000Z"),
        status: "VOID",
        costCenterId: null,
        lines: [],
      },
    });

    await expect(
      voidJournalEntry(tx, {
        businessId: "biz-1",
        journalEntryId: "jrn-voided",
        reason: "Coba void ulang",
      })
    ).rejects.toThrow(/sudah dibatalkan/i);
  });
});
