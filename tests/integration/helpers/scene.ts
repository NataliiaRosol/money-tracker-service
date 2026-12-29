import { prisma } from '../../../src/lib/prisma.js';

export function createAccount(
  ownerId: string,
  data: {
    currency?: string;
    archived?: boolean;
    initialBalance?: string;
    includeInTotal?: boolean;
  } = {},
) {
  return prisma.account.create({ data: { ownerId, name: 'Card', currency: 'UAH', ...data } });
}

export function createCategory(
  userId: string,
  data: { name?: string; type?: 'EXPENSE' | 'INCOME' } = {},
) {
  return prisma.category.create({ data: { userId, name: 'Food', type: 'EXPENSE', ...data } });
}

// authorId null: the author's user was deleted (the relation is onDelete: SetNull).
// date is 'YYYY-MM-DD', like in a request
export function insertTransaction(
  accountId: string,
  categoryId: string,
  authorId: string | null,
  data: { amount?: string; date?: string; description?: string; createdAt?: Date } = {},
) {
  const { date = '2026-11-16', ...rest } = data;
  return prisma.transaction.create({
    data: { accountId, categoryId, authorId, amount: '100', ...rest, date: new Date(date) },
  });
}

// The owner's shared UAH account with an editor and a viewer, a stranger with no access,
// the owner's category and one transaction by the owner and one by the editor.
// The emails can be the same in every test: resetDb empties the database before each one
export async function setupSharedAccount() {
  const createUser = (name: string) => prisma.user.create({ data: { email: `${name}@test.com` } });
  const owner = await createUser('owner');
  const editor = await createUser('editor');
  const viewer = await createUser('viewer');
  const stranger = await createUser('stranger');

  const account = await createAccount(owner.id);
  await prisma.accountMember.createMany({
    data: [
      { accountId: account.id, userId: editor.id, role: 'EDITOR' },
      { accountId: account.id, userId: viewer.id, role: 'VIEWER' },
    ],
  });

  // in a shared account everyone uses the owner's categories
  const category = await createCategory(owner.id);
  const ownerTx = await insertTransaction(account.id, category.id, owner.id);
  const editorTx = await insertTransaction(account.id, category.id, editor.id);

  return { owner, editor, viewer, stranger, account, category, ownerTx, editorTx };
}
