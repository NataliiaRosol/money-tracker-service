import { AppError } from '../../errors/AppError.js';
import type { AccountRole, Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';

// рахунки, які бачить користувач: свої + ті, де він учасник
export function accessibleAccounts(userId: string) {
  return {
    OR: [{ ownerId: userId }, { members: { some: { userId } } }],
  } satisfies Prisma.AccountWhereInput;
}

// роль поточного юзера в рахунку, як її бачить API. OWNER визначається через Account.ownerId,
// тому він є тут, але не в AccountRole (там лише ролі учасників, які зберігаються в БД)
export type AccountAccessRole = 'OWNER' | AccountRole;

export type AccountAccess = {
  role: AccountAccessRole;
  ownerId: string; // категорії рахунку — це категорії власника
  archived: boolean;
  currency: string; // суми транзакцій — у валюті рахунку, тож перенесення між валютами заборонене
};

// роль у рахунку + те, що потрібно перевіркам далі, одним запитом.
// 404, а не 403, якщо доступу немає, щоб не підтверджувати, що рахунок існує
export async function getAccountAccess(userId: string, accountId: string): Promise<AccountAccess> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: {
      ownerId: true,
      archived: true,
      currency: true,
      members: { where: { userId }, select: { role: true } },
    },
  });
  if (!account) throw AppError.notFound('Account not found', 'ACCOUNT_NOT_FOUND');

  const { members, ...rest } = account;
  if (rest.ownerId === userId) return { ...rest, role: 'OWNER' };
  if (!members[0]) throw AppError.notFound('Account not found', 'ACCOUNT_NOT_FOUND');
  return { ...rest, role: members[0].role };
}

// дії тільки для власника: змінити чи видалити рахунок, керувати запрошеннями й учасниками.
// Учасник рахунок бачить, тому отримує 403; сторонній — 404 з getAccountAccess
export async function assertAccountOwner(
  userId: string,
  accountId: string,
): Promise<AccountAccess> {
  const access = await getAccountAccess(userId, accountId);
  if (access.role !== 'OWNER')
    throw AppError.forbidden('Only the account owner can perform this action', 'NOT_ACCOUNT_OWNER');
  return access;
}
