import { CURRENCIES, type Currency } from '../config/constants.js';
import { AppError } from '../errors/AppError.js';
import { Prisma } from '../generated/prisma/client.js';
import { prisma } from './prisma.js';

export type ExchangeRates = {
  // price of 1 unit of the currency in UAH
  uah: Record<Currency, Prisma.Decimal>;
  date: string; // YYYY-MM-DD, the day NBU set the rates for
};

const ratesUnavailable = (message: string) =>
  AppError.serviceUnavailable(message, 'RATES_UNAVAILABLE');

// The latest saved rates. Requests never call NBU: the exchange-rates job keeps the table up to date
// (jobs/exchangeRates.ts), so a slow or down NBU makes the rates older, not the requests slower or failing.
// 503 only while nothing is saved yet: the job has never succeeded since the database was created
export async function getExchangeRates(): Promise<ExchangeRates> {
  const latest = await prisma.exchangeRate.findFirst({
    orderBy: { date: 'desc' },
    select: { date: true },
  });
  if (!latest) throw ratesUnavailable('No exchange rates have been saved yet');

  const rows = await prisma.exchangeRate.findMany({
    where: { date: latest.date },
    select: { currency: true, rate: true },
  });
  const date = latest.date.toISOString().slice(0, 10);

  // the job saves every currency of a day in one transaction, so a row can be missing only
  // for a currency added to CURRENCIES after the last run: it appears with the next one
  const rateOf = (currency: Currency) => {
    const row = rows.find((r) => r.currency === currency);
    if (!row) throw ratesUnavailable(`No ${currency} rate saved for ${date}`);
    return row.rate;
  };

  return {
    uah: { UAH: new Prisma.Decimal(1), USD: rateOf('USD'), EUR: rateOf('EUR') },
    date,
  };
}

function isCurrency(value: string): value is Currency {
  return (CURRENCIES as readonly string[]).includes(value);
}

// NBU gives every rate relative to UAH, so USD → EUR goes through UAH.
// rates may be null when the caller knows nothing needs converting
export function convert(
  amount: Prisma.Decimal,
  from: string,
  to: string,
  rates: ExchangeRates | null,
) {
  if (from === to) return amount;
  if (!rates) throw new Error(`No exchange rates to convert ${from} → ${to}`);
  if (!isCurrency(from) || !isCurrency(to)) {
    throw new Error(`Unsupported currency conversion: ${from} → ${to}`);
  }
  return amount.times(rates.uah[from]).dividedBy(rates.uah[to]);
}
