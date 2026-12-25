import { prisma } from "../../db";
import { dec, round2, toMoneyString } from "../../lib/money";

/**
 * Pure helper mengonversi nominal mata uang asing ke mata uang dasar bisnis (IDR).
 */
export function convertToBaseCurrency(
  amount: string | number,
  exchangeRate: string | number
): string {
  const amtDec = dec(amount);
  const rateDec = dec(exchangeRate);
  if (rateDec.lessThanOrEqualTo(0)) {
    return toMoneyString(amtDec);
  }
  return toMoneyString(round2(amtDec.times(rateDec)));
}

export async function getLatestExchangeRate(
  businessId: string,
  fromCurrency: string,
  toCurrency: string
): Promise<string> {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();
  if (from === to) return "1.000000";

  const latest = await prisma.currencyRate.findFirst({
    where: { businessId, fromCurrency: from, toCurrency: to },
    orderBy: { effectiveDate: "desc" },
  });
  return latest ? latest.rate.toString() : "1.000000";
}
