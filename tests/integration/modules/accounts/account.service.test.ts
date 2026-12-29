import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../../../../src/lib/prisma.js';
import {
  getAccountById,
  getTotalBalance,
} from '../../../../src/modules/accounts/account.service.js';
import { resetDb } from '../../helpers/db.js';
import { createAccount, createCategory, insertTransaction } from '../../helpers/scene.js';

beforeEach(async () => {
  await resetDb();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(() => prisma.$disconnect());

async function setup(baseCurrency = 'UAH') {
  const user = await prisma.user.create({ data: { email: 'anna@test.com', baseCurrency } });
  const food = await createCategory(user.id);
  const salary = await createCategory(user.id, { name: 'Salary', type: 'INCOME' });

  const income = (accountId: string, amount: string, date = '2026-12-10') =>
    insertTransaction(accountId, salary.id, user.id, { amount, date });
  const expense = (accountId: string, amount: string, date = '2026-12-10') =>
    insertTransaction(accountId, food.id, user.id, { amount, date });

  return { user, income, expense };
}

// UAH for 1 unit of the currency, as the exchange-rates job stores them
function addRates(date: string, usd: string, eur: string) {
  return prisma.exchangeRate.createMany({
    data: [
      { date: new Date(date), currency: 'USD', rate: usd },
      { date: new Date(date), currency: 'EUR', rate: eur },
    ],
  });
}

describe('account balance', () => {
  it('is the initial balance plus income minus expenses', async () => {
    const { user, income, expense } = await setup();
    const account = await createAccount(user.id, { initialBalance: '1000' });
    const other = await createAccount(user.id);
    await income(account.id, '500');
    await income(account.id, '300');
    await expense(account.id, '200');
    await expense(other.id, '999');

    const result = await getAccountById(user.id, account.id);
    expect(result.balance.toString()).toBe('1600');
  });

  it('is the initial balance when there are no transactions', async () => {
    const { user } = await setup();
    const account = await createAccount(user.id, { initialBalance: '250.5' });

    const result = await getAccountById(user.id, account.id);
    expect(result.balance.toString()).toBe('250.5');
  });
});

describe('monthIncome and monthExpense', () => {
  it('count only the current month, while the balance counts everything', async () => {
    const { user, income, expense } = await setup();
    const account = await createAccount(user.id);
    await income(account.id, '100', '2026-12-01');
    await income(account.id, '50', '2026-12-31');
    await income(account.id, '1000', '2026-11-30');
    await income(account.id, '2000', '2027-01-01');
    await expense(account.id, '30', '2026-12-10');
    await expense(account.id, '70', '2026-11-30');

    const result = await getAccountById(user.id, account.id);
    expect(result.monthIncome.toString()).toBe('150');
    expect(result.monthExpense.toString()).toBe('30');
    expect(result.balance.toString()).toBe('3050');
  });

  // 00:30 on Dec 1 in Kyiv is still Nov 30 in UTC
  it('take the month in UTC', async () => {
    vi.setSystemTime(new Date('2026-11-30T22:30:00Z'));
    const { user, income } = await setup();
    const account = await createAccount(user.id);
    await income(account.id, '100', '2026-11-30');
    await income(account.id, '500', '2026-12-01');

    const result = await getAccountById(user.id, account.id);
    expect(result.monthIncome.toString()).toBe('100');
  });
});

describe('getTotalBalance', () => {
  it('converts every account to the base currency', async () => {
    const { user, income } = await setup();
    await addRates('2026-12-15', '40', '50');
    await createAccount(user.id, { initialBalance: '1000' });
    const usd = await createAccount(user.id, { currency: 'USD', initialBalance: '100' });
    await createAccount(user.id, { currency: 'EUR', initialBalance: '10' });
    await income(usd.id, '10');

    const result = await getTotalBalance(user.id);
    expect(result.currency).toBe('UAH');
    expect(result.total.toString()).toBe('5900'); // 1000 + (100 + 10) × 40 + 10 × 50
    expect(result.monthIncome.toString()).toBe('400');
    expect(result.ratesDate).toBe('2026-12-15');
  });

  it('converts into a base currency other than UAH', async () => {
    const { user } = await setup('USD');
    await addRates('2026-12-15', '40', '50');
    await createAccount(user.id, { initialBalance: '4000' });

    const result = await getTotalBalance(user.id);
    expect(result.total.toString()).toBe('100');
  });

  it('uses the latest saved rates', async () => {
    const { user } = await setup();
    await addRates('2026-12-14', '30', '45');
    await addRates('2026-12-15', '40', '50');
    await createAccount(user.id, { currency: 'USD', initialBalance: '1' });

    const result = await getTotalBalance(user.id);
    expect(result.total.toString()).toBe('40');
  });

  it('leaves out accounts with includeInTotal off', async () => {
    const { user } = await setup();
    await createAccount(user.id, { initialBalance: '1000' });
    await createAccount(user.id, { initialBalance: '500', includeInTotal: false });

    const result = await getTotalBalance(user.id);
    expect(result.total.toString()).toBe('1000');
    expect(result.accountsCount).toBe(1);
  });

  it('leaves out archived accounts', async () => {
    const { user } = await setup();
    await createAccount(user.id, { initialBalance: '1000' });
    await createAccount(user.id, { initialBalance: '500', archived: true });

    const result = await getTotalBalance(user.id);
    expect(result.total.toString()).toBe('1000');
  });

  // a new database has no rates until the job's first run
  it('needs no rates when every account is in the base currency', async () => {
    const { user } = await setup();
    await createAccount(user.id, { initialBalance: '1000' });

    const result = await getTotalBalance(user.id);
    expect(result.total.toString()).toBe('1000');
    expect(result.rates).toBeNull();
  });

  it('fails with 503 RATES_UNAVAILABLE when a conversion has no rates', async () => {
    const { user } = await setup();
    await createAccount(user.id, { currency: 'USD', initialBalance: '100' });

    await expect(getTotalBalance(user.id)).rejects.toMatchObject({
      statusCode: 503,
      code: 'RATES_UNAVAILABLE',
    });
  });
});
