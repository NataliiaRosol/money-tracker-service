import { z } from 'zod';
import { NBU_URL } from '../config/constants.js';
import { Prisma } from '../generated/prisma/client.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';

// a background job, nobody waits for it, so NBU can take its time
const FETCH_TIMEOUT_MS = 10_000;

const nbuResponseSchema = z.array(
  z.object({
    cc: z.string(),
    rate: z.number().positive(),
    exchangedate: z.string().regex(/^\d{2}\.\d{2}\.\d{4}$/), // DD.MM.YYYY
  }),
);

async function fetchNbuRates() {
  const res = await fetch(NBU_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`NBU responded with ${res.status}`);

  const items = nbuResponseSchema.parse(await res.json());
  const usd = items.find((i) => i.cc === 'USD');
  const eur = items.find((i) => i.cc === 'EUR');
  if (!usd || !eur) throw new Error('NBU response has no USD or EUR rate');

  const [day, month, year] = usd.exchangedate.split('.');
  return {
    date: `${year}-${month}-${day}`,
    rates: [
      { currency: 'USD', rate: new Prisma.Decimal(usd.rate) },
      { currency: 'EUR', rate: new Prisma.Decimal(eur.rate) },
    ],
  };
}

// The only place that talks to NBU. Runs on start and every hour (server.ts): NBU sets the rate once a day,
// so the hourly runs pick up a new day soon enough and are also the retries after a failure.
// While NBU is down, requests keep using the last saved rates
export async function refreshExchangeRates() {
  const { date, rates } = await fetchNbuRates();
  const day = new Date(date); // YYYY-MM-DD is parsed as UTC midnight, which is what @db.Date stores

  // one transaction, so the latest day always has every currency (getExchangeRates relies on it).
  // upsert: the same day is fetched every hour, and several server instances may run the job
  await prisma.$transaction(
    rates.map(({ currency, rate }) =>
      prisma.exchangeRate.upsert({
        where: { date_currency: { date: day, currency } },
        create: { date: day, currency, rate },
        update: { rate },
      }),
    ),
  );

  logger.info(
    { date, rates: Object.fromEntries(rates.map((r) => [r.currency, r.rate.toString()])) },
    'Exchange rates updated',
  );
}
