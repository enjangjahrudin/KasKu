import { describe, expect, it } from "vitest";
import { parseBankMutationCsv } from "../service";

describe("bank mutation CSV parser", () => {
  it("parses comma-delimited Indonesian bank CSV with DD/MM/YYYY and Rp formatting", () => {
    const csv = `\uFEFFTanggal,Keterangan,Debit,Kredit,Saldo
24/12/2026,"Transfer masuk PT Nusantara",0,"Rp 5.550.000,00","Rp 15.550.000,00"
25/12/2026,Pembayaran listrik,"Rp 500.000,00",0,"Rp 15.050.000,00"`;

    const rows = parseBankMutationCsv(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      txDate: "2026-12-24",
      description: "Transfer masuk PT Nusantara",
      debit: "0.00",
      credit: "5550000.00",
      balance: "15550000.00",
    });
    expect(rows[1]).toMatchObject({
      txDate: "2026-12-25",
      description: "Pembayaran listrik",
      debit: "500000.00",
      credit: "0.00",
    });
  });

  it("parses semicolon-delimited CSV with Amount + Type (DB/CR) columns", () => {
    const csv = `Date;Description;Amount;Type
2026-12-20;Customer Payment;2500000.00;CR
2026-12-21;Admin Fee;15000.00;DB`;

    const rows = parseBankMutationCsv(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0].credit).toBe("2500000.00");
    expect(rows[0].debit).toBe("0.00");
    expect(rows[1].debit).toBe("15000.00");
    expect(rows[1].credit).toBe("0.00");
  });

  it("rejects empty or invalid CSV headers", () => {
    expect(() => parseBankMutationCsv("hanya satu baris")).toThrow();
    expect(() => parseBankMutationCsv("Foo,Bar\n1,2")).toThrow(/Tanggal/i);
  });
});
