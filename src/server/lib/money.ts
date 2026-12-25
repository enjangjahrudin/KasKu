import Decimal from "decimal.js";
import { AppError } from "./errors";

// Konfigurasi aritmetika finansial presisi tetap (bebas floating-point drift)
const MoneyDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type MoneyInput = string | number | Decimal | { toString(): string };

export function dec(value: MoneyInput | null | undefined): Decimal {
  if (value === null || value === undefined || value === "") {
    return new MoneyDecimal(0);
  }
  return new MoneyDecimal(value.toString());
}

export function round2(value: MoneyInput): Decimal {
  return dec(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function addMoney(...values: MoneyInput[]): Decimal {
  let acc = new MoneyDecimal(0);
  for (const val of values) {
    acc = acc.plus(dec(val));
  }
  return round2(acc);
}

export function subMoney(a: MoneyInput, b: MoneyInput): Decimal {
  return round2(dec(a).minus(dec(b)));
}

export function mulMoney(a: MoneyInput, b: MoneyInput): Decimal {
  return round2(dec(a).times(dec(b)));
}

export function pctOf(amount: MoneyInput, percent: MoneyInput): Decimal {
  return round2(dec(amount).times(dec(percent)).dividedBy(100));
}

export function toMoneyString(value: MoneyInput): string {
  return round2(value).toFixed(2);
}

export function formatIDR(
  value: MoneyInput,
  options?: { withDecimals?: boolean }
): string {
  const d = round2(value);
  const isNegative = d.isNegative();
  const abs = d.abs();
  const [intPart, fracPart] = abs.toFixed(2).split(".");
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const body =
    options?.withDecimals || fracPart !== "00"
      ? `Rp ${formattedInt},${fracPart}`
      : `Rp ${formattedInt}`;
  return isNegative ? `-${body}` : body;
}

export interface InvoiceLineCalcInput {
  quantity: MoneyInput;
  unitPrice: MoneyInput;
  discountAmount?: MoneyInput;
  taxRatePercent?: MoneyInput;
  taxType?: "ADDITIVE" | "WITHHOLDING";
}

export interface InvoiceTotalsOptions {
  discountType?: "FIXED" | "PERCENT" | null;
  discountValue?: MoneyInput;
  shippingAmount?: MoneyInput;
}

export interface InvoiceTotalsResult {
  lines: Array<{
    gross: Decimal;
    discountAmount: Decimal;
    lineTotal: Decimal;
    additiveTaxAmount: Decimal;
    withholdingTaxAmount: Decimal;
  }>;
  subtotal: Decimal;
  lineDiscountTotal: Decimal;
  subtotalDiscountAmount: Decimal;
  discountAmount: Decimal;
  taxAmount: Decimal;
  withholdingAmount: Decimal;
  shippingAmount: Decimal;
  totalAmount: Decimal;
}

export function calculateInvoiceTotals(
  items: InvoiceLineCalcInput[],
  options: InvoiceTotalsOptions = {}
): InvoiceTotalsResult {
  let subtotal = new MoneyDecimal(0);
  let lineDiscountTotal = new MoneyDecimal(0);
  let taxAmount = new MoneyDecimal(0);
  let withholdingAmount = new MoneyDecimal(0);

  const computedLines = items.map((item) => {
    const qty = dec(item.quantity);
    const price = dec(item.unitPrice);
    if (qty.isNegative() || price.isNegative()) {
      throw new AppError(
        "INVALID_AMOUNT",
        "Kuantitas dan harga satuan tidak boleh negatif.",
        400
      );
    }

    const gross = round2(qty.times(price));
    const discount = round2(item.discountAmount ?? 0);
    if (discount.isNegative() || discount.greaterThan(gross)) {
      throw new AppError(
        "INVALID_DISCOUNT",
        "Diskon baris harus berada antara 0 dan total harga baris.",
        400
      );
    }

    const lineTotal = round2(gross.minus(discount));
    const rate = dec(item.taxRatePercent ?? 0);

    let additiveTaxAmount = new MoneyDecimal(0);
    let withholdingTaxAmount = new MoneyDecimal(0);
    if (rate.greaterThan(0)) {
      const computedTax = pctOf(lineTotal, rate);
      if (item.taxType === "WITHHOLDING") {
        withholdingTaxAmount = computedTax;
      } else {
        additiveTaxAmount = computedTax;
      }
    }

    subtotal = subtotal.plus(gross);
    lineDiscountTotal = lineDiscountTotal.plus(discount);
    taxAmount = taxAmount.plus(additiveTaxAmount);
    withholdingAmount = withholdingAmount.plus(withholdingTaxAmount);

    return {
      gross,
      discountAmount: discount,
      lineTotal,
      additiveTaxAmount,
      withholdingTaxAmount,
    };
  });

  subtotal = round2(subtotal);
  lineDiscountTotal = round2(lineDiscountTotal);
  const netAfterLineDiscounts = round2(subtotal.minus(lineDiscountTotal));

  let subtotalDiscountAmount = new MoneyDecimal(0);
  if (options.discountType && dec(options.discountValue ?? 0).greaterThan(0)) {
    if (options.discountType === "PERCENT") {
      const pct = dec(options.discountValue);
      if (pct.greaterThan(100)) {
        throw new AppError(
          "INVALID_DISCOUNT",
          "Persentase diskon tidak boleh melebihi 100%.",
          400
        );
      }
      subtotalDiscountAmount = pctOf(netAfterLineDiscounts, pct);
    } else {
      subtotalDiscountAmount = round2(options.discountValue ?? 0);
      if (subtotalDiscountAmount.greaterThan(netAfterLineDiscounts)) {
        throw new AppError(
          "INVALID_DISCOUNT",
          "Diskon subtotal tidak boleh melebihi subtotal tagihan.",
          400
        );
      }
    }
  }

  const discountAmount = round2(lineDiscountTotal.plus(subtotalDiscountAmount));
  const shippingAmount = round2(options.shippingAmount ?? 0);
  taxAmount = round2(taxAmount);
  withholdingAmount = round2(withholdingAmount);

  const totalAmount = round2(
    subtotal.minus(discountAmount).plus(taxAmount).plus(shippingAmount)
  );

  return {
    lines: computedLines,
    subtotal,
    lineDiscountTotal,
    subtotalDiscountAmount,
    discountAmount,
    taxAmount,
    withholdingAmount,
    shippingAmount,
    totalAmount,
  };
}

export interface JournalLineInput {
  accountId: string;
  contactId?: string | null;
  debit?: MoneyInput;
  credit?: MoneyInput;
  description?: string | null;
}

export interface ValidatedJournalResult {
  totalDebit: Decimal;
  totalCredit: Decimal;
  lines: Array<{
    accountId: string;
    contactId: string | null;
    debit: Decimal;
    credit: Decimal;
    description: string | null;
  }>;
}

export function validateJournalBalance(
  lines: JournalLineInput[]
): ValidatedJournalResult {
  if (!Array.isArray(lines) || lines.length < 2) {
    throw new AppError(
      "JOURNAL_MIN_LINES",
      "Jurnal berpasangan minimal memiliki 2 baris (debit & kredit).",
      422
    );
  }

  let totalDebit = new MoneyDecimal(0);
  let totalCredit = new MoneyDecimal(0);

  const normalizedLines = lines.map((line, index) => {
    const debit = round2(line.debit ?? 0);
    const credit = round2(line.credit ?? 0);

    if (debit.isNegative() || credit.isNegative()) {
      throw new AppError(
        "JOURNAL_NEGATIVE_AMOUNT",
        `Baris jurnal #${index + 1} tidak boleh bernilai negatif.`,
        422
      );
    }

    const bothPositive = debit.greaterThan(0) && credit.greaterThan(0);
    const bothZero = debit.isZero() && credit.isZero();
    if (bothPositive || bothZero) {
      throw new AppError(
        "JOURNAL_INVALID_LINE",
        `Baris jurnal #${index + 1} harus mengisi tepat salah satu sisi (debit ATAU kredit > 0).`,
        422
      );
    }

    totalDebit = totalDebit.plus(debit);
    totalCredit = totalCredit.plus(credit);

    return {
      accountId: line.accountId,
      contactId: line.contactId ?? null,
      debit,
      credit,
      description: line.description ?? null,
    };
  });

  totalDebit = round2(totalDebit);
  totalCredit = round2(totalCredit);

  if (!totalDebit.equals(totalCredit)) {
    throw new AppError(
      "JOURNAL_UNBALANCED",
      `Jurnal tidak seimbang: Total Debit (${totalDebit.toFixed(2)}) ≠ Total Kredit (${totalCredit.toFixed(2)}).`,
      422,
      {
        totalDebit: totalDebit.toFixed(2),
        totalCredit: totalCredit.toFixed(2),
      }
    );
  }

  return { totalDebit, totalCredit, lines: normalizedLines };
}
