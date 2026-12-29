import { DEMO_USER_EMAIL, DEMO_USER_ID, DEMO_USER_NAME } from '../../config/constants.js';
import { prisma } from '../../lib/prisma.js';
import { getDefaultCategories } from '../categories/category.defaults.js';
import { buildDemoTransactions, DEMO_ACCOUNTS } from './demo.data.js';

function getId(ids: Map<string, string>, key: string) {
  const id = ids.get(key);
  if (!id) throw new Error(`Demo data refers to an unknown "${key}"`);
  return id;
}

// creates the demo user or returns their data to the initial state. Sessions stay: visitors aren't logged out
export async function resetDemoUser() {
  const profile = {
    email: DEMO_USER_EMAIL,
    name: DEMO_USER_NAME,
    passwordHash: null, // the only way in is POST /auth/demo
    emailVerifiedAt: new Date(),
    baseCurrency: 'UAH',
    isDemo: true,
  };

  await prisma.$transaction(
    async (tx) => {
      // goes first: it locks the row, so parallel resets run one after another
      const { id: userId } = await tx.user.upsert({
        where: { id: DEMO_USER_ID },
        create: { id: DEMO_USER_ID, ...profile },
        update: profile,
      });

      // accounts before categories: a category with transactions can't be deleted
      await tx.account.deleteMany({ where: { ownerId: userId } });
      await tx.category.deleteMany({ where: { userId } });
      await tx.accountInvitation.deleteMany({ where: { email: DEMO_USER_EMAIL } });

      const categories = await tx.category.createManyAndReturn({
        data: getDefaultCategories('en').map((c) => ({ ...c, userId })),
        select: { id: true, name: true, type: true },
      });
      const categoryIds = new Map(categories.map((c) => [`${c.type}:${c.name}`, c.id]));

      const accountIds = new Map<string, string>();
      for (const { key, ...data } of DEMO_ACCOUNTS) {
        const account = await tx.account.create({ data: { ...data, ownerId: userId } });
        accountIds.set(key, account.id);
      }

      await tx.transaction.createMany({
        data: buildDemoTransactions(new Date()).map(({ account, type, category, ...data }) => ({
          ...data,
          accountId: getId(accountIds, account),
          categoryId: getId(categoryIds, `${type}:${category}`),
          authorId: userId,
        })),
      });

      await tx.user.update({
        where: { id: userId },
        data: { defaultAccountId: getId(accountIds, 'card') },
      });
    },
    { timeout: 20_000 },
  );
}
