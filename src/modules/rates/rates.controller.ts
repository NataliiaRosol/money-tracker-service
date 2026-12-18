import type { Request, Response } from 'express';
import { getExchangeRates } from '../../lib/currency.js';
import { sendOk } from '../../lib/respond.js';
import { exchangeRatesSchema } from './rates.docs.js';

export async function getRatesController(_req: Request, res: Response) {
  const { date, uah } = await getExchangeRates();
  sendOk(res, 200, exchangeRatesSchema, { date, rates: uah });
}
