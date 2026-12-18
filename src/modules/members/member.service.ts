import { AppError } from '../../errors/AppError.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import {
  assertAccountOwner,
  getAccountAccess,
  type AccountAccessRole,
} from '../accounts/account.access.js';
import type { UpdateMemberInput } from './member.schema.js';

const memberUserSelect = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
} satisfies Prisma.UserSelect;

type MemberUser = Prisma.UserGetPayload<{ select: typeof memberUserSelect }>;

// one flat shape for the owner and the members, so the client renders a single list
function toMember(user: MemberUser, role: AccountAccessRole, joinedAt: Date) {
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    role,
    joinedAt,
  };
}

// anyone with access sees who else has it: the members share the account's money, so they should know with whom
export async function getAccountMembers(userId: string, accountId: string) {
  await getAccountAccess(userId, accountId);

  const account = await prisma.account.findUniqueOrThrow({
    where: { id: accountId },
    select: {
      createdAt: true,
      owner: { select: memberUserSelect },
      members: {
        select: { role: true, createdAt: true, user: { select: memberUserSelect } },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  // the owner isn't an AccountMember row (it's Account.ownerId), so it's added first by hand.
  // Their joinedAt is when the account was created
  return [
    toMember(account.owner, 'OWNER', account.createdAt),
    ...account.members.map((member) => toMember(member.user, member.role, member.createdAt)),
  ];
}

export async function updateMemberRole(
  userId: string,
  accountId: string,
  memberId: string,
  data: UpdateMemberInput,
) {
  await assertAccountOwner(userId, accountId);
  // the owner has no AccountMember row, so without this check it would be a confusing 404
  if (memberId === userId)
    throw AppError.badRequest("The owner's role can't be changed", 'OWNER_ROLE_LOCKED');

  const where = { accountId_userId: { accountId, userId: memberId } };
  const existing = await prisma.accountMember.findUnique({ where, select: { userId: true } });
  if (!existing) throw AppError.notFound('Member not found', 'MEMBER_NOT_FOUND');

  // works on an archived account too: access rules can change even while it takes no transactions
  const member = await prisma.accountMember.update({
    where,
    data: { role: data.role },
    select: { role: true, createdAt: true, user: { select: memberUserSelect } },
  });
  return toMember(member.user, member.role, member.createdAt);
}

// the owner removes anyone; a member can remove only themselves, i.e. leave the account.
// Their transactions stay in the account: they are the owner's money, authorId just shows who added them
export async function removeMember(userId: string, accountId: string, memberId: string) {
  const { role } = await getAccountAccess(userId, accountId);
  const isSelf = memberId === userId;

  if (isSelf && role === 'OWNER') {
    throw AppError.badRequest(
      "The owner can't leave their own account: delete it instead",
      'OWNER_CANNOT_LEAVE',
    );
  }
  if (!isSelf && role !== 'OWNER') {
    throw AppError.forbidden(
      'Only the account owner can remove other members',
      'NOT_ACCOUNT_OWNER',
    );
  }

  // no defaultAccountId to clear: only the owner can make an account their default
  const { count } = await prisma.accountMember.deleteMany({
    where: { accountId, userId: memberId },
  });
  if (count === 0) throw AppError.notFound('Member not found', 'MEMBER_NOT_FOUND');
}
