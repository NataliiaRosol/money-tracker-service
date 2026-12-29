import { describe, expect, it } from 'vitest';
import { convert, type ExchangeRates } from '../../../src/lib/currency.js';
import { Prisma } from '../../../src/generated/prisma/client.js';

const d = (value: string | number) => new Prisma.Decimal(value);

const rates: ExchangeRates = {
  uah: { UAH: d(1), USD: d(40), EUR: d(50) },
  date: '2026-12-21',
};
const rates3 = { ...rates, uah: { ...rates.uah, USD: d(3) } };
const rates415 = { ...rates, uah: { ...rates.uah, USD: d('41.5') } };

describe('convert', () => {
  it('returns the amount as is when the currencies match, even without rates', () => {
    const amount = d(100);
    expect(convert(amount, 'UAH', 'UAH', null)).toBe(amount);
    expect(convert(amount, 'USD', 'USD', null)).toBe(amount);
  });

  it('throws without rates', () => {
    expect(() => convert(d(100), 'USD', 'UAH', null)).toThrow(
      'No exchange rates to convert USD → UAH',
    );
  });

  it('throws on an unsupported currency on either side', () => {
    expect(() => convert(d(100), 'GBP', 'UAH', rates)).toThrow(
      'Unsupported currency conversion: GBP → UAH',
    );
    expect(() => convert(d(100), 'UAH', 'GBP', rates)).toThrow(
      'Unsupported currency conversion: UAH → GBP',
    );
  });

  it.each<[number, string, string, number]>([
    [100, 'USD', 'UAH', 4000],
    [4000, 'UAH', 'USD', 100],
    [100, 'USD', 'EUR', 80],
    [100, 'EUR', 'USD', 125],
  ])('converts %s %s to %s: %s', (amount, from, to, expected) => {
    expect(convert(d(amount), from, to, rates)).toEqual(d(expected));
  });

  // an account balance goes below zero when expenses exceed it, or with a negative initial balance
  it('keeps a negative amount negative', () => {
    expect(convert(d(-100), 'USD', 'UAH', rates)).toEqual(d(-4000));
  });

  // with plain JS numbers 0.1 * 3 is 0.30000000000000004
  it('keeps decimal precision', () => {
    expect(convert(d('0.1'), 'USD', 'UAH', rates3)).toEqual(d('0.3'));
  });

  // getTotalBalance rounds once at the end, so rounding errors don't add up
  it('does not round', () => {
    expect(convert(d(100), 'UAH', 'USD', rates415).decimalPlaces()).toBeGreaterThan(2);
  });
});
