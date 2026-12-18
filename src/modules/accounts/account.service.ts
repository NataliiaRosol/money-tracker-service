import { AppError } from '../../errors/AppError.js';
import { Prisma, type CategoryType } from '../../generated/prisma/client.js';
import { convert, getExchangeRates } from '../../lib/currency.js';
import { prisma } from '../../lib/prisma.js';
import { getCategories } from '../categories/category.service.js';
import type { ListCategoriesQuery } from '../categories/category.schema.js';
import {
  accessibleAccounts,
  assertAccountOwner,
  getAccountAccess,
  type AccountAccessRole,
} from './account.access.js';
import type {
  CreateAccountInput,
  ListAccountsQuery,
  UpdateAccountInput,
} from './account.schema.js';

async function sumByAccount(
  accountIds: string[],
  type: CategoryType,
  range: { from?: Date; to?: Date } = {},
) {
  const rows = await prisma.transaction.groupBy({
    by: ['accountId'],
    where: {
      accountId: { in: accountIds },
      category: { type },
      date: {
        ...(range.from && { gte: range.from }),
        ...(range.to && { lt: range.to }),
      },
    },
    _sum: { amount: true },
  });

  return new Map(rows.map((r) => [r.accountId, r._sum?.amount ?? new Prisma.Decimal(0)]));
}

// transaction.date is @db.Date (stored as UTC midnight), so month boundaries are in UTC too
function currentMonthRange() {
  const now = new Date();
  return {
    from: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    to: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
  };
}

type Decimal = InstanceType<typeof Prisma.Decimal>;

// Loads all-time balance and this month's income/expense for the given accounts.
// Returns a lookup, so every caller (list, single account, total) counts them the same way.
async function getAccountTotals(accountIds: string[]) {
  const month = currentMonthRange();
  const [incomeSums, expenseSums, monthIncomeSums, monthExpenseSums] = await Promise.all([
    sumByAccount(accountIds, 'INCOME'),
    sumByAccount(accountIds, 'EXPENSE'),
    sumByAccount(accountIds, 'INCOME', month),
    sumByAccount(accountIds, 'EXPENSE', month),
  ]);

  const zero = new Prisma.Decimal(0);
  return (account: { id: string; initialBalance: Decimal }) => ({
    balance: account.initialBalance
      .plus(incomeSums.get(account.id) ?? zero)
      .minus(expenseSums.get(account.id) ?? zero),
    monthIncome: monthIncomeSums.get(account.id) ?? zero,
    monthExpense: monthExpenseSums.get(account.id) ?? zero,
  });
}

async function getDefaultAccountId(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { defaultAccountId: true },
  });
  return user?.defaultAccountId ?? null;
}

// the same short user in owner and members. name is optional, so email is there for the client to fall back to
const accountUserSelect = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
} satisfies Prisma.UserSelect;

// the account's fields a client gets (accountSchema in account.docs.ts), plus whose it is and who it's
// shared with: every account response carries both. The fields are listed one by one, and the rows are
// spread into responses as they are, so a new column stays out of them until it's added here on purpose
const accountSelect = {
  id: true,
  ownerId: true,
  name: true,
  type: true,
  currency: true,
  initialBalance: true,
  icon: true,
  color: true,
  archived: true,
  includeInTotal: true,
  createdAt: true,
  updatedAt: true,
  owner: { select: accountUserSelect },
  members: {
    select: { role: true, user: { select: accountUserSelect } },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.AccountSelect;

type AccountSharing = Prisma.AccountGetPayload<{ select: typeof accountSelect }>;

// sharing fields, the same in the list, a single account and a new one. All members are listed to everyone
// with access, like GET /accounts/:id/members: the owner sees whom they shared it with, a member sees with whom
function sharingOf(account: Pick<AccountSharing, 'ownerId' | 'owner' | 'members'>, userId: string) {
  const isMine = account.ownerId === userId;
  // the owner is decided by ownerId (AccountRole has no OWNER); accessibleAccounts guarantees
  // that anyone else who got this account is one of the members
  const role: AccountAccessRole = isMine
    ? 'OWNER'
    : account.members.find((m) => m.user.id === userId)!.role;
  return {
    owner: account.owner,
    members: account.members.map(({ user, role }) => ({ ...user, role })),
    isShared: account.members.length > 0,
    isMine,
    role,
  };
}

// only existence matters, so it stops at the first row instead of counting all of them
async function accountHasTransactions(accountId: string) {
  const transaction = await prisma.transaction.findFirst({
    where: { accountId },
    select: { id: true },
  });
  return transaction !== null;
}

export async function getAccounts(userId: string, query: ListAccountsQuery) {
  const accounts = await prisma.account.findMany({
    where: {
      ...accessibleAccounts(userId),
      ...(query.type && { type: query.type }),
      ...(query.includeArchived === false && { archived: false }),
    },
    select: accountSelect,
    orderBy: [{ archived: 'asc' }, { name: 'asc' }],
  });

  const [totalsOf, defaultAccountId] = await Promise.all([
    getAccountTotals(accounts.map((a) => a.id)),
    getDefaultAccountId(userId),
  ]);

  return accounts.map(({ owner, members, ...account }) => ({
    ...account,
    ...totalsOf(account),
    ...sharingOf({ ownerId: account.ownerId, owner, members }, userId),
    isDefault: account.id === defaultAccountId,
  }));
}

// Balance and this month's income/expense of all included accounts,
// converted to the user's base currency by NBU rates
export async function getTotalBalance(userId: string) {
  const [user, accounts] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { baseCurrency: true } }),
    // archived and "not in total" accounts are filtered out here, so their transactions aren't summed at all.
    // Only the user's own accounts: shared ones belong to someone else's money, so they stay out of the total
    prisma.account.findMany({
      where: { ownerId: userId, archived: false, includeInTotal: true },
      select: { id: true, currency: true, initialBalance: true },
    }),
  ]);

  // rates are read only when there is something to convert: if every account is in the base currency,
  // the total doesn't depend on them and works even before the first rates are saved
  const needsRates = accounts.some((a) => a.currency !== user.baseCurrency);
  const [totalsOf, rates] = await Promise.all([
    getAccountTotals(accounts.map((a) => a.id)),
    needsRates ? getExchangeRates() : null,
  ]);

  const zero = new Prisma.Decimal(0);
  type Totals = { balance: Decimal; monthIncome: Decimal; monthExpense: Decimal };
  const emptyTotals: Totals = { balance: zero, monthIncome: zero, monthExpense: zero };

  // sum per currency first, so each currency is converted once
  const sums = new Map<string, Totals>();
  for (const account of accounts) {
    const current = sums.get(account.currency) ?? emptyTotals;
    const { balance, monthIncome, monthExpense } = totalsOf(account);
    sums.set(account.currency, {
      balance: current.balance.plus(balance),
      monthIncome: current.monthIncome.plus(monthIncome),
      monthExpense: current.monthExpense.plus(monthExpense),
    });
  }

  const byCurrency = Array.from(sums, ([currency, totals]) => ({ currency, ...totals }));

  const toBase = (amount: Decimal, currency: string) =>
    convert(amount, currency, user.baseCurrency, rates);
  const total = byCurrency.reduce<Totals>(
    (acc, { currency, balance, monthIncome, monthExpense }) => ({
      balance: acc.balance.plus(toBase(balance, currency)),
      monthIncome: acc.monthIncome.plus(toBase(monthIncome, currency)),
      monthExpense: acc.monthExpense.plus(toBase(monthExpense, currency)),
    }),
    emptyTotals,
  );

  return {
    currency: user.baseCurrency,
    total: total.balance.toDecimalPlaces(2),
    monthIncome: total.monthIncome.toDecimalPlaces(2),
    monthExpense: total.monthExpense.toDecimalPlaces(2),
    // how many accounts the total is made of, counted with the same filter
    accountsCount: accounts.length,
    byCurrency,
    // null when nothing was converted, so no rates were fetched
    rates: rates?.uah ?? null,
    ratesDate: rates?.date ?? null,
  };
}

export async function getAccountById(userId: string, accountId: string) {
  const found = await prisma.account.findFirst({
    where: {
      id: accountId,
      ...accessibleAccounts(userId),
    },
    select: accountSelect,
  });

  if (!found) {
    throw AppError.notFound('Account not found', 'ACCOUNT_NOT_FOUND');
  }

  const { owner, members, ...account } = found;

  const [totalsOf, defaultAccountId, hasTransactions] = await Promise.all([
    getAccountTotals([account.id]),
    getDefaultAccountId(userId),
    accountHasTransactions(account.id),
  ]);

  return {
    ...account,
    ...totalsOf(account),
    ...sharingOf({ ownerId: account.ownerId, owner, members }, userId),
    isDefault: account.id === defaultAccountId,
    // the edit form unlocks the currency field only while this is false
    hasTransactions,
  };
}

// the categories a transaction in this account can use: always the owner's, so an editor picks
// from the same list as the owner. Any member can read them: a VIEWER needs them for filters
export async function getAccountCategories(
  userId: string,
  accountId: string,
  query: ListCategoriesQuery,
) {
  const { ownerId } = await getAccountAccess(userId, accountId);
  return getCategories(ownerId, query);
}

export async function createAccount(userId: string, data: CreateAccountInput) {
  const existing = await prisma.account.findFirst({
    where: {
      ownerId: userId,
      name: { equals: data.name, mode: 'insensitive' },
    },
  });

  if (existing) {
    throw AppError.conflict('Account with this name already exists', 'ACCOUNT_NAME_TAKEN');
  }

  const account = await prisma.account.create({
    data: {
      ownerId: userId,
      name: data.name,
      currency: data.currency,
      ...(data.type && { type: data.type }),
      ...(data.initialBalance && { initialBalance: data.initialBalance }),
      icon: data.icon ?? null,
      color: data.color ?? null,
      includeInTotal: data.includeInTotal ?? data.type !== 'SAVINGS',
    },
    // members is always empty here, but the owner has to be loaded anyway, and the same select
    // keeps the response in the same shape as getAccountById
    select: accountSelect,
  });

  const { owner, members, ...rest } = account;

  // a new account has no transactions yet, so the totals are known without querying.
  // isDefault too: nothing sets a new account as the default.
  // Same shape as getAccountById, so the client handles every account response the same way
  const zero = new Prisma.Decimal(0);
  return {
    ...rest,
    balance: rest.initialBalance,
    monthIncome: zero,
    monthExpense: zero,
    ...sharingOf({ ownerId: rest.ownerId, owner, members }, userId),
    isDefault: false,
    hasTransactions: false,
  };
}

export async function updateAccount(userId: string, accountId: string, data: UpdateAccountInput) {
  // a member sees the account (GET works for them), so they get 403 here, not 404.
  // The check already reads the account, so its currency comes from there
  const { currency } = await assertAccountOwner(userId, accountId);

  if (data.name !== undefined) {
    const duplicate = await prisma.account.findFirst({
      where: {
        ownerId: userId,
        name: { equals: data.name, mode: 'insensitive' },
        id: { not: accountId },
      },
    });
    if (duplicate)
      throw AppError.conflict('Account with this name already exists', 'ACCOUNT_NAME_TAKEN');
  }

  // transaction amounts have no currency of their own, they're in the account's one.
  // Changing it would silently turn e.g. 100 UAH into 100 USD.
  // Sending the same currency is fine: the edit form may send all fields at once
  if (
    data.currency !== undefined &&
    data.currency !== currency &&
    (await accountHasTransactions(accountId))
  ) {
    throw AppError.conflict(
      "Currency can't be changed: the account already has transactions",
      'ACCOUNT_CURRENCY_LOCKED',
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.account.update({
      where: { id: accountId },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.type !== undefined && { type: data.type }),
        ...(data.currency !== undefined && { currency: data.currency }),
        ...(data.initialBalance !== undefined && { initialBalance: data.initialBalance }),
        ...(data.icon !== undefined && { icon: data.icon }),
        ...(data.color !== undefined && { color: data.color }),
        ...(data.archived !== undefined && { archived: data.archived }),
        ...(data.includeInTotal !== undefined && { includeInTotal: data.includeInTotal }),
      },
    });

    // an archived account can't take new transactions, so it can't stay the default either
    if (data.archived) {
      await tx.user.updateMany({
        where: { id: userId, defaultAccountId: accountId },
        data: { defaultAccountId: null },
      });
    }
  });

  return getAccountById(userId, accountId);
}

export async function deleteAccount(userId: string, accountId: string) {
  // a member gets 403, as in updateAccount
  await assertAccountOwner(userId, accountId);

  // members and pending invitations go with it (onDelete: Cascade)
  const { count } = await prisma.account.deleteMany({ where: { id: accountId } });
  if (count === 0) throw AppError.notFound('Account not found', 'ACCOUNT_NOT_FOUND');
}
