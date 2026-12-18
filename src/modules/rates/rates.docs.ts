import { z } from 'zod';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { CURRENCIES } from '../../config/constants.js';
import { decimal, errorResponse, json, ok, unauthorized } from '../../docs/common.js';

// UAH per 1 unit of every currency; the same shape as TotalBalance.rates
export const currencyRatesSchema = z.record(z.enum(CURRENCIES), decimal);
export const currencyRatesExample = { UAH: '1', USD: '41.25', EUR: '48.1' };

export const exchangeRatesSchema = z
  .object({
    date: z.iso
      .date()
      .meta({ description: 'The day NBU set these rates for', example: '2026-12-17' }),
    rates: currencyRatesSchema.meta({
      description: 'NBU rates: UAH per 1 unit of the currency',
      example: currencyRatesExample,
    }),
  })
  .meta({ id: 'ExchangeRates' });

// one for /rates and /accounts/total: both fail only before the first rates are saved
export const ratesUnavailable = errorResponse(
  'No exchange rates saved yet: NBU has been unavailable since the database was created',
  'RATES_UNAVAILABLE',
);

export const ratesPaths: ZodOpenApiPathsObject = {
  '/rates': {
    get: {
      tags: ['Rates'],
      summary: 'Курси НБУ',
      description:
        'Останні збережені офіційні курси НБУ. Сервер оновлює їх у фоні щогодини, а запити читають лише з бази, ' +
        'тож якщо НБУ недоступний, повертаються попередні курси (за яку вони дату — у date). ' +
        'Ті самі курси використовує GET /accounts/total.',
      responses: {
        '200': { description: 'OK', content: json(ok(exchangeRatesSchema)) },
        '401': unauthorized,
        '503': ratesUnavailable,
      },
    },
  },
};
