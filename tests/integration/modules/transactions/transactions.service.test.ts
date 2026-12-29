import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../../../src/lib/prisma.js';
import {
  listTransactionsQuerySchema,
  TRANSACTION_SORTS,
} from '../../../../src/modules/transactions/transactions.schema.js';
import {
  createTransaction,
  deleteTransaction,
  getTransactionById,
  getTransactions,
  updateTransaction,
} from '../../../../src/modules/transactions/transactions.service.js';
import { resetDb } from '../../helpers/db.js';
import {
  createAccount,
  createCategory,
  insertTransaction,
  setupSharedAccount,
} from '../../helpers/scene.js';

beforeEach(resetDb);
// close the database connection, so the test process can exit
afterAll(() => prisma.$disconnect());

// the service throws an AppError: its status and code are what the client gets
async function expectError(promise: Promise<unknown>, statusCode: number, code: string) {
  await expect(promise).rejects.toMatchObject({ statusCode, code });
}

// a valid body for createTransaction
const body = (accountId: string, categoryId: string) => ({
  accountId,
  categoryId,
  amount: '10',
  date: new Date('2026-11-16'),
});

const archive = (accountId: string) =>
  prisma.account.update({ where: { id: accountId }, data: { archived: true } });

// the schema fills in sort, page and limit, as it does for a real request
const query = (params: Record<string, unknown> = {}) => listTransactionsQuerySchema.parse(params);

describe('createTransaction', () => {
  it.each(['owner', 'editor'] as const)('lets the %s add a transaction', async (role) => {
    const s = await setupSharedAccount();
    const transaction = await createTransaction(s[role].id, body(s.account.id, s.category.id));
    expect(transaction.authorId).toBe(s[role].id);
  });

  it('forbids the viewer and creates nothing', async () => {
    const s = await setupSharedAccount();
    await expectError(
      createTransaction(s.viewer.id, body(s.account.id, s.category.id)),
      403,
      'VIEWER_CANNOT_EDIT',
    );
    expect(await prisma.transaction.count()).toBe(2); // only the two from setupSharedAccount
  });

  // 404, not 403: a stranger doesn't even learn that the account exists
  it('answers a stranger as if the account did not exist', async () => {
    const s = await setupSharedAccount();
    await expectError(
      createTransaction(s.stranger.id, body(s.account.id, s.category.id)),
      404,
      'ACCOUNT_NOT_FOUND',
    );
  });

  it.each(['owner', 'editor'] as const)(
    'does not let the %s add to an archived account',
    async (role) => {
      const s = await setupSharedAccount();
      await archive(s.account.id);
      await expectError(
        createTransaction(s[role].id, body(s.account.id, s.category.id)),
        400,
        'ACCOUNT_ARCHIVED',
      );
    },
  );

  // rights are checked first: someone without them doesn't learn the account's state
  it('tells the viewer about rights, not about the archive', async () => {
    const s = await setupSharedAccount();
    await archive(s.account.id);
    await expectError(
      createTransaction(s.viewer.id, body(s.account.id, s.category.id)),
      403,
      'VIEWER_CANNOT_EDIT',
    );
  });

  // a shared account uses the owner's categories, even when the editor adds a transaction
  it("rejects the editor's own category in the owner's account", async () => {
    const s = await setupSharedAccount();
    const editorCategory = await createCategory(s.editor.id);
    await expectError(
      createTransaction(s.editor.id, body(s.account.id, editorCategory.id)),
      404,
      'CATEGORY_NOT_FOUND',
    );
  });

  describe('without accountId', () => {
    it('uses the default account', async () => {
      const s = await setupSharedAccount();
      await prisma.user.update({
        where: { id: s.owner.id },
        data: { defaultAccountId: s.account.id },
      });
      const { accountId: _omitted, ...withoutAccount } = body(s.account.id, s.category.id);

      const transaction = await createTransaction(s.owner.id, withoutAccount);
      expect(transaction.accountId).toBe(s.account.id);
    });

    it('fails when no default account is set', async () => {
      const s = await setupSharedAccount();
      const { accountId: _omitted, ...withoutAccount } = body(s.account.id, s.category.id);
      await expectError(
        createTransaction(s.owner.id, withoutAccount),
        400,
        'DEFAULT_ACCOUNT_NOT_SET',
      );
    });
  });
});

describe('updateTransaction', () => {
  it.each(['ownerTx', 'editorTx'] as const)('lets the owner change %s', async (tx) => {
    const s = await setupSharedAccount();
    const updated = await updateTransaction(s.owner.id, s[tx].id, { amount: '20' });
    expect(updated.amount.toString()).toBe('20');
  });

  it('lets the editor change their own transaction', async () => {
    const s = await setupSharedAccount();
    const updated = await updateTransaction(s.editor.id, s.editorTx.id, { amount: '20' });
    expect(updated.amount.toString()).toBe('20');
  });

  it("forbids the editor to change the owner's transaction", async () => {
    const s = await setupSharedAccount();
    await expectError(
      updateTransaction(s.editor.id, s.ownerTx.id, { amount: '20' }),
      403,
      'NOT_TRANSACTION_AUTHOR',
    );
  });

  // authorId is null once the author's user is deleted: then only the owner can change it
  it('leaves a transaction without an author to the owner only', async () => {
    const s = await setupSharedAccount();
    const orphan = await insertTransaction(s.account.id, s.category.id, null);
    await expectError(
      updateTransaction(s.editor.id, orphan.id, { amount: '20' }),
      403,
      'NOT_TRANSACTION_AUTHOR',
    );
    const updated = await updateTransaction(s.owner.id, orphan.id, { amount: '20' });
    expect(updated.amount.toString()).toBe('20');
  });

  it('forbids the viewer', async () => {
    const s = await setupSharedAccount();
    await expectError(
      updateTransaction(s.viewer.id, s.ownerTx.id, { amount: '20' }),
      403,
      'VIEWER_CANNOT_EDIT',
    );
  });

  // the transaction is looked up among the accounts the user sees, so a stranger
  // gets TRANSACTION_NOT_FOUND here, not ACCOUNT_NOT_FOUND as in createTransaction
  it('answers a stranger as if the transaction did not exist', async () => {
    const s = await setupSharedAccount();
    await expectError(
      updateTransaction(s.stranger.id, s.ownerTx.id, { amount: '20' }),
      404,
      'TRANSACTION_NOT_FOUND',
    );
  });

  describe('in an archived account', () => {
    it.each([
      ['owner', 'ownerTx'],
      ['editor', 'editorTx'],
    ] as const)('does not let the %s change %s', async (role, tx) => {
      const s = await setupSharedAccount();
      await archive(s.account.id);
      await expectError(
        updateTransaction(s[role].id, s[tx].id, { amount: '20' }),
        400,
        'ACCOUNT_ARCHIVED',
      );
    });

    // rights first, as in createTransaction
    it("tells the editor about rights for the owner's transaction", async () => {
      const s = await setupSharedAccount();
      await archive(s.account.id);
      await expectError(
        updateTransaction(s.editor.id, s.ownerTx.id, { amount: '20' }),
        403,
        'NOT_TRANSACTION_AUTHOR',
      );
    });

    it('tells the viewer about rights', async () => {
      const s = await setupSharedAccount();
      await archive(s.account.id);
      await expectError(
        updateTransaction(s.viewer.id, s.ownerTx.id, { amount: '20' }),
        403,
        'VIEWER_CANNOT_EDIT',
      );
    });
  });

  it("rejects a category that isn't the owner's", async () => {
    const s = await setupSharedAccount();
    const editorCategory = await createCategory(s.editor.id);
    await expectError(
      updateTransaction(s.editor.id, s.editorTx.id, { categoryId: editorCategory.id }),
      404,
      'CATEGORY_NOT_FOUND',
    );
  });

  describe('moving to another account', () => {
    it("moves it to another of the owner's accounts in the same currency", async () => {
      const s = await setupSharedAccount();
      const second = await createAccount(s.owner.id);
      const updated = await updateTransaction(s.owner.id, s.ownerTx.id, { accountId: second.id });
      expect(updated.accountId).toBe(second.id);
    });

    // otherwise an editor could take transactions out of the owner's account into their own
    it('does not move it to an account of another owner', async () => {
      const s = await setupSharedAccount();
      const editorAccount = await createAccount(s.editor.id);
      await expectError(
        updateTransaction(s.editor.id, s.editorTx.id, { accountId: editorAccount.id }),
        400,
        'TRANSACTION_OWNER_MISMATCH',
      );
    });

    // the amount has no currency of its own: 100 UAH would silently become 100 USD
    it('does not move it to an account in another currency', async () => {
      const s = await setupSharedAccount();
      const usdAccount = await createAccount(s.owner.id, { currency: 'USD' });
      await expectError(
        updateTransaction(s.owner.id, s.ownerTx.id, { accountId: usdAccount.id }),
        400,
        'TRANSACTION_CURRENCY_MISMATCH',
      );
    });

    it('does not move it to an archived account', async () => {
      const s = await setupSharedAccount();
      const archived = await createAccount(s.owner.id, { archived: true });
      await expectError(
        updateTransaction(s.owner.id, s.ownerTx.id, { accountId: archived.id }),
        400,
        'ACCOUNT_ARCHIVED',
      );
    });

    // a move adds the transaction to the new account, so the user must be able to edit it too
    it('does not move it to an account where the user is a viewer', async () => {
      const s = await setupSharedAccount();
      const second = await createAccount(s.owner.id);
      await prisma.accountMember.create({
        data: { accountId: second.id, userId: s.editor.id, role: 'VIEWER' },
      });
      await expectError(
        updateTransaction(s.editor.id, s.editorTx.id, { accountId: second.id }),
        403,
        'VIEWER_CANNOT_EDIT',
      );
    });

    it('does not move it to an account the user has no access to', async () => {
      const s = await setupSharedAccount();
      const strangerAccount = await createAccount(s.stranger.id);
      await expectError(
        updateTransaction(s.owner.id, s.ownerTx.id, { accountId: strangerAccount.id }),
        404,
        'ACCOUNT_NOT_FOUND',
      );
    });
  });
});

describe('deleteTransaction', () => {
  const exists = async (id: string) =>
    (await prisma.transaction.findUnique({ where: { id } })) !== null;

  it.each(['ownerTx', 'editorTx'] as const)('lets the owner delete %s', async (tx) => {
    const s = await setupSharedAccount();
    await deleteTransaction(s.owner.id, s[tx].id);
    expect(await exists(s[tx].id)).toBe(false);
  });

  it('lets the editor delete their own transaction', async () => {
    const s = await setupSharedAccount();
    await deleteTransaction(s.editor.id, s.editorTx.id);
    expect(await exists(s.editorTx.id)).toBe(false);
  });

  it("forbids the editor to delete the owner's transaction and keeps it", async () => {
    const s = await setupSharedAccount();
    await expectError(deleteTransaction(s.editor.id, s.ownerTx.id), 403, 'NOT_TRANSACTION_AUTHOR');
    expect(await exists(s.ownerTx.id)).toBe(true);
  });

  it('forbids the viewer', async () => {
    const s = await setupSharedAccount();
    await expectError(deleteTransaction(s.viewer.id, s.ownerTx.id), 403, 'VIEWER_CANNOT_EDIT');
  });

  it('answers a stranger as if the transaction did not exist', async () => {
    const s = await setupSharedAccount();
    await expectError(deleteTransaction(s.stranger.id, s.ownerTx.id), 404, 'TRANSACTION_NOT_FOUND');
  });

  it('does not let even the owner delete from an archived account', async () => {
    const s = await setupSharedAccount();
    await archive(s.account.id);
    await expectError(deleteTransaction(s.owner.id, s.ownerTx.id), 400, 'ACCOUNT_ARCHIVED');
  });
});

describe('who sees the transactions', () => {
  it.each(['owner', 'editor', 'viewer'] as const)('shows a transaction to the %s', async (role) => {
    const s = await setupSharedAccount();
    const transaction = await getTransactionById(s[role].id, s.ownerTx.id);
    expect(transaction.id).toBe(s.ownerTx.id);
  });

  it('hides a transaction from a stranger', async () => {
    const s = await setupSharedAccount();
    await expectError(
      getTransactionById(s.stranger.id, s.ownerTx.id),
      404,
      'TRANSACTION_NOT_FOUND',
    );
  });

  it("lists the account's transactions to the viewer", async () => {
    const s = await setupSharedAccount();
    const { meta } = await getTransactions(s.viewer.id, query());
    expect(meta.total).toBe(2);
  });

  it('lists nothing to a stranger', async () => {
    const s = await setupSharedAccount();
    const { meta } = await getTransactions(s.stranger.id, query());
    expect(meta.total).toBe(0);
  });

  // the filter only narrows down what the user may see, it doesn't open other accounts
  it("doesn't let a stranger in through the accountIds filter", async () => {
    const s = await setupSharedAccount();
    const { meta } = await getTransactions(s.stranger.id, query({ accountIds: s.account.id }));
    expect(meta.total).toBe(0);
  });
});

describe('getTransactions: filters, sorting and pagination', () => {
  // Five transactions of one user, each different in what the filters and sorts look at:
  //
  //        account  category          amount   date        description
  //   t1   card     food (EXPENSE)    100      2026-11-01  Coffee with friends
  //   t2   card     food              250.50   2026-11-15  Groceries
  //   t3   cash     food              40       2026-11-30  coffee to go
  //   t4   card     salary (INCOME)   30000    2026-11-05  November salary
  //   t5   cash     food              500      2026-12-01  (none)
  async function setupList() {
    const owner = await prisma.user.create({ data: { email: 'owner@test.com' } });
    const card = await createAccount(owner.id);
    const cash = await createAccount(owner.id);
    const food = await createCategory(owner.id);
    const salary = await createCategory(owner.id, { name: 'Salary', type: 'INCOME' });

    const t1 = await insertTransaction(card.id, food.id, owner.id, {
      amount: '100',
      date: '2026-11-01',
      description: 'Coffee with friends',
    });
    const t2 = await insertTransaction(card.id, food.id, owner.id, {
      amount: '250.50',
      date: '2026-11-15',
      description: 'Groceries',
    });
    const t3 = await insertTransaction(cash.id, food.id, owner.id, {
      amount: '40',
      date: '2026-11-30',
      description: 'coffee to go',
    });
    const t4 = await insertTransaction(card.id, salary.id, owner.id, {
      amount: '30000',
      date: '2026-11-05',
      description: 'November salary',
    });
    const t5 = await insertTransaction(cash.id, food.id, owner.id, {
      amount: '500',
      date: '2026-12-01',
    });

    return { owner, card, cash, food, salary, t1, t2, t3, t4, t5 };
  }

  // compares ids in any order: the filter tests check which rows come back, the sort tests the order
  function expectIds(result: { items: { id: string }[] }, expected: { id: string }[]) {
    expect(result.items.map((t) => t.id).sort()).toEqual(expected.map((t) => t.id).sort());
  }

  describe('filters', () => {
    it('returns everything without filters', async () => {
      const s = await setupList();
      expectIds(await getTransactions(s.owner.id, query()), [s.t1, s.t2, s.t3, s.t4, s.t5]);
    });

    it('filters by account', async () => {
      const s = await setupList();
      const result = await getTransactions(s.owner.id, query({ accountIds: s.cash.id }));
      expectIds(result, [s.t3, s.t5]);
    });

    it('filters by category', async () => {
      const s = await setupList();
      const result = await getTransactions(s.owner.id, query({ categoryIds: s.salary.id }));
      expectIds(result, [s.t4]);
    });

    // a transaction has no type of its own: it comes from the category
    it('filters by type', async () => {
      const s = await setupList();
      expectIds(await getTransactions(s.owner.id, query({ type: 'INCOME' })), [s.t4]);
      expectIds(await getTransactions(s.owner.id, query({ type: 'EXPENSE' })), [
        s.t1,
        s.t2,
        s.t3,
        s.t5,
      ]);
    });

    it('searches the description ignoring the letter case', async () => {
      const s = await setupList();
      const result = await getTransactions(s.owner.id, query({ search: 'COFFEE' }));
      expectIds(result, [s.t1, s.t3]);
    });

    // t1 is on the first day and t3 on the last one: both are in
    it('includes both ends of the date range', async () => {
      const s = await setupList();
      const result = await getTransactions(
        s.owner.id,
        query({ from: '2026-11-01', to: '2026-11-30' }),
      );
      expectIds(result, [s.t1, s.t2, s.t3, s.t4]);
    });

    // t1 is exactly 100 and t5 exactly 500: both are in
    it('includes both ends of the amount range', async () => {
      const s = await setupList();
      const result = await getTransactions(
        s.owner.id,
        query({ minAmount: '100', maxAmount: '500' }),
      );
      expectIds(result, [s.t1, s.t2, s.t5]);
    });

    it('combines filters: a row must match all of them', async () => {
      const s = await setupList();
      const result = await getTransactions(
        s.owner.id,
        query({ accountIds: s.card.id, type: 'EXPENSE' }),
      );
      expectIds(result, [s.t1, s.t2]);
    });

    // total comes from a separate count query: it must use the same filters as the list
    it('counts total and totalPages over the filtered rows only', async () => {
      const s = await setupList();
      const result = await getTransactions(s.owner.id, query({ accountIds: s.cash.id, limit: 1 }));
      expect(result.items).toHaveLength(1);
      expect(result.meta).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });
    });
  });

  describe('sorting', () => {
    // amount_desc puts 30000 before 500: amounts are compared as numbers, not as text
    it.each([
      ['date_desc', ['t5', 't3', 't2', 't4', 't1']],
      ['date_asc', ['t1', 't4', 't2', 't3', 't5']],
      ['amount_desc', ['t4', 't5', 't2', 't1', 't3']],
      ['amount_asc', ['t3', 't1', 't2', 't5', 't4']],
    ] as const)('sorts by %s', async (sort, order) => {
      const s = await setupList();
      const result = await getTransactions(s.owner.id, query({ sort }));
      expect(result.items.map((t) => t.id)).toEqual(order.map((key) => s[key].id));
    });

    it('sorts by date_desc when no sort is given', async () => {
      const s = await setupList();
      const result = await getTransactions(s.owner.id, query());
      expect(result.items.map((t) => t.id)).toEqual([s.t5.id, s.t3.id, s.t2.id, s.t4.id, s.t1.id]);
    });
  });

  describe('pagination', () => {
    it('splits the rows into pages', async () => {
      const s = await setupList();

      const page1 = await getTransactions(s.owner.id, query({ limit: 2, page: 1 }));
      expect(page1.items).toHaveLength(2);
      expect(page1.meta).toEqual({ page: 1, limit: 2, total: 5, totalPages: 3 });

      const page3 = await getTransactions(s.owner.id, query({ limit: 2, page: 3 }));
      expect(page3.items).toHaveLength(1);
    });

    it('returns an empty page past the last one, with the same total', async () => {
      const s = await setupList();
      const result = await getTransactions(s.owner.id, query({ limit: 2, page: 4 }));
      expect(result.items).toEqual([]);
      expect(result.meta.total).toBe(5);
    });

    // Five rows equal in every sort field (date, amount and even createdAt): only the id at the end
    // of transactionOrderBy decides their order. Postgres doesn't promise any order for rows that tie,
    // so without it each page could come in its own order, and a row would show up twice or never.
    // Taken from the schema, so a sort added later is checked too
    it.each(TRANSACTION_SORTS)(
      'goes through all pages without repeating or skipping a row (%s)',
      async (sort) => {
        const owner = await prisma.user.create({ data: { email: 'owner@test.com' } });
        const account = await createAccount(owner.id);
        const category = await createCategory(owner.id);
        const createdAt = new Date('2026-11-16T10:00:00Z');
        const all = await Promise.all(
          Array.from({ length: 5 }, () =>
            insertTransaction(account.id, category.id, owner.id, { createdAt }),
          ),
        );

        const seen: string[] = [];
        for (const page of [1, 2, 3]) {
          const { items } = await getTransactions(owner.id, query({ sort, limit: 2, page }));
          seen.push(...items.map((t) => t.id));
        }

        expect(seen.sort()).toEqual(all.map((t) => t.id).sort());
      },
    );
  });
});
