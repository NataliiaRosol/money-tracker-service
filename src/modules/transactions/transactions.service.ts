import { AppError } from '../../errors/AppError.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { accessibleAccounts, getAccountAccess } from '../accounts/account.access.js';
import type {
  CreateTransactionInput,
  ListTransactionsQuery,
  TransactionSort,
  UpdateTransactionInput,
} from './transactions.schema.js';

// the trailing unique fields keep the order stable, so pages never overlap or skip rows
const transactionOrderBy = {
  date_desc: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
  date_asc: [{ date: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
  amount_desc: [{ amount: 'desc' }, { date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
  amount_asc: [{ amount: 'asc' }, { date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
} satisfies Record<TransactionSort, Prisma.TransactionOrderByWithRelationInput[]>;

// one shape for the list and a single transaction (transactionSchema in transactions.docs.ts).
// The transaction's own fields are listed one by one too, so a new column stays out of responses
// until it's added here on purpose. author is everywhere: in a shared account the list shows
// who added each transaction, and the client needs it to know which ones an EDITOR may change
const transactionSelect = {
  id: true,
  accountId: true,
  categoryId: true,
  authorId: true,
  amount: true,
  date: true,
  description: true,
  createdAt: true,
  updatedAt: true,
  account: { select: { id: true, name: true, currency: true, icon: true, color: true } },
  category: { select: { id: true, name: true, type: true, icon: true, color: true } },
  author: { select: { id: true, name: true, avatarUrl: true } },
} satisfies Prisma.TransactionSelect;

// the user must be the owner or an editor of the account: a VIEWER only reads.
// Returns the access, so callers don't load the account again
async function assertCanEdit(userId: string, accountId: string) {
  // 404 when the user has no access at all, so it also covers "account doesn't exist"
  const access = await getAccountAccess(userId, accountId);
  if (access.role === 'VIEWER')
    throw AppError.forbidden(
      'You do not have permission to modify this account',
      'VIEWER_CANNOT_EDIT',
    );
  return access;
}

// changing or deleting an existing transaction: a VIEWER changes nothing, an EDITOR only the transactions
// they added, the owner any in their account. authorId is null if the author was deleted: then only the owner can.
// An archived account is frozen: nobody, not even the owner, changes or deletes its transactions until it's unarchived.
// Rights are checked first: a VIEWER gets 403, not a hint about the account's state
async function assertCanModifyTransaction(
  userId: string,
  transaction: { accountId: string; authorId: string | null },
) {
  const { role, archived } = await assertCanEdit(userId, transaction.accountId);
  if (role === 'EDITOR' && transaction.authorId !== userId) {
    throw AppError.forbidden(
      'An editor can only change their own transactions',
      'NOT_TRANSACTION_AUTHOR',
    );
  }
  if (archived)
    throw AppError.badRequest(
      'Cannot change a transaction of an archived account',
      'ACCOUNT_ARCHIVED',
    );
}

// the user can edit the account, and it must not be archived: an archived account is frozen and takes no new transactions.
// Returns the owner and the currency: the category and a move are checked against them
async function assertAccountWritable(userId: string, accountId: string) {
  const { archived, ownerId, currency } = await assertCanEdit(userId, accountId);
  if (archived)
    throw AppError.badRequest(
      'Cannot add a transaction to an archived account',
      'ACCOUNT_ARCHIVED',
    );
  return { ownerId, currency };
}

async function resolveAccountId(userId: string, accountId: string | undefined) {
  if (accountId) return accountId;

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { defaultAccountId: true },
  });
  if (!user.defaultAccountId)
    throw AppError.badRequest(
      'accountId is required: no default account is set',
      'DEFAULT_ACCOUNT_NOT_SET',
    );
  return user.defaultAccountId;
}

// a transaction uses the categories of its account's owner, so in a shared account everyone picks
// from one list (GET /accounts/:id/categories). Income/expense comes from the category, so the transaction gets its type from here
async function assertCategoryExists(ownerId: string, categoryId: string) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId: ownerId },
    select: { id: true },
  });
  if (!category) throw AppError.notFound('Category not found', 'CATEGORY_NOT_FOUND');
}

export async function getTransactions(userId: string, query: ListTransactionsQuery) {
  const { page, limit } = query;

  const where: Prisma.TransactionWhereInput = {
    account: accessibleAccounts(userId),
    ...(query.accountIds && { accountId: { in: query.accountIds } }),
    ...(query.categoryIds && { categoryId: { in: query.categoryIds } }),
    ...(query.type && { category: { type: query.type } }),
    ...(query.search && { description: { contains: query.search, mode: 'insensitive' } }),
    date: {
      ...(query.from && { gte: query.from }),
      ...(query.to && { lte: query.to }),
    },
    amount: {
      ...(query.minAmount && { gte: query.minAmount }),
      ...(query.maxAmount && { lte: query.maxAmount }),
    },
  };

  const [items, total] = await Promise.all([
    prisma.transaction.findMany({
      where,
      orderBy: transactionOrderBy[query.sort],
      skip: (page - 1) * limit,
      take: limit,
      select: transactionSelect,
    }),
    prisma.transaction.count({ where }),
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function createTransaction(userId: string, data: CreateTransactionInput) {
  const accountId = await resolveAccountId(userId, data.accountId);

  // the default account is checked too: ownership and archived state could change since it was set.
  // One after the other: the category must belong to the account's owner, known only after this check
  const { ownerId } = await assertAccountWritable(userId, accountId);
  await assertCategoryExists(ownerId, data.categoryId);

  return prisma.transaction.create({
    data: {
      accountId,
      categoryId: data.categoryId,
      authorId: userId,
      amount: data.amount,
      date: data.date,
      // empty string after trim → null
      description: data.description || null,
    },
    select: transactionSelect,
  });
}

export async function getTransactionById(userId: string, transactionId: string) {
  const transaction = await prisma.transaction.findFirst({
    where: { id: transactionId, account: accessibleAccounts(userId) },
    select: transactionSelect,
  });
  if (!transaction) throw AppError.notFound('Transaction not found', 'TRANSACTION_NOT_FOUND');
  return transaction;
}

export async function updateTransaction(
  userId: string,
  transactionId: string,
  data: UpdateTransactionInput,
) {
  // accessibleAccounts only proves the user can see it, so accountId and authorId are needed for the checks below,
  // and the owner and currency for the move checks
  const transaction = await prisma.transaction.findFirst({
    where: { id: transactionId, account: accessibleAccounts(userId) },
    select: {
      accountId: true,
      authorId: true,
      account: { select: { ownerId: true, currency: true } },
    },
  });
  if (!transaction) throw AppError.notFound('Transaction not found', 'TRANSACTION_NOT_FOUND');

  const [, target] = await Promise.all([
    // a VIEWER sees the transaction but can't change it, an EDITOR changes only their own
    assertCanModifyTransaction(userId, transaction),
    // moving to another account means adding a transaction there, so that account is checked too.
    // The same accountId isn't a move: the edit form may send all fields at once
    data.accountId !== undefined &&
      data.accountId !== transaction.accountId &&
      assertAccountWritable(userId, data.accountId),
    // check only what changes; undefined means the field is not being updated.
    // The current owner is right even on a move: a move can't change the owner (checked below)
    data.categoryId !== undefined &&
      assertCategoryExists(transaction.account.ownerId, data.categoryId),
  ]);

  // a move stays within one owner's accounts: otherwise an editor could take the owner's transaction
  // into their own account, or into a third person's shared one
  if (target && target.ownerId !== transaction.account.ownerId) {
    throw AppError.badRequest(
      'A transaction can only be moved to another account of the same owner',
      'TRANSACTION_OWNER_MISMATCH',
    );
  }

  // the amount has no currency of its own, it's in the account's one: moving 100 UAH
  // to a USD account would silently turn it into 100 USD (same reason as ACCOUNT_CURRENCY_LOCKED)
  if (target && target.currency !== transaction.account.currency) {
    throw AppError.badRequest(
      'A transaction can only be moved to an account in the same currency',
      'TRANSACTION_CURRENCY_MISMATCH',
    );
  }

  return prisma.transaction.update({
    where: { id: transactionId },
    data: {
      ...(data.accountId !== undefined && { accountId: data.accountId }),
      ...(data.categoryId !== undefined && { categoryId: data.categoryId }),
      ...(data.amount !== undefined && { amount: data.amount }),
      ...(data.date !== undefined && { date: data.date }),
      // null or empty string clears the description
      ...(data.description !== undefined && { description: data.description || null }),
    },
    select: transactionSelect,
  });
}

export async function deleteTransaction(userId: string, transactionId: string) {
  const transaction = await prisma.transaction.findFirst({
    where: { id: transactionId, account: accessibleAccounts(userId) },
    select: { accountId: true, authorId: true },
  });
  if (!transaction) throw AppError.notFound('Transaction not found', 'TRANSACTION_NOT_FOUND');

  // a VIEWER sees the transaction but can't delete it, an EDITOR deletes only their own
  await assertCanModifyTransaction(userId, transaction);

  // deleteMany, not delete: it doesn't throw if the transaction was deleted in the meantime
  const { count } = await prisma.transaction.deleteMany({ where: { id: transactionId } });
  if (count === 0) throw AppError.notFound('Transaction not found', 'TRANSACTION_NOT_FOUND');
}
