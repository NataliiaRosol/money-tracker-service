import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { AccountRole } from '../../generated/prisma/enums.js';
import type { Language } from '../../lib/i18n.js';
import { logger } from '../../lib/logger.js';
import { sendEmail } from '../../lib/mailer.js';
import { prisma } from '../../lib/prisma.js';
import { assertAccountOwner } from '../accounts/account.access.js';
import { getAccountById } from '../accounts/account.service.js';
import type { CreateInvitationInput } from './invitation.schema.js';
import { invitationEmail } from './invitation.template.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// an invitation as the account owner sees it (AccountInvitation in invitation.docs.ts). Listed one by one,
// so a new column (a token for accepting by link, say) stays out of responses until it's added here on purpose
const invitationSelect = {
  id: true,
  accountId: true,
  email: true,
  role: true,
  expiresAt: true,
  createdAt: true,
} satisfies Prisma.AccountInvitationSelect;

// an invitation is tied to an email, and only a verified one proves the inbox is theirs:
// otherwise anyone could sign up with someone else's address and see, accept or decline their invitations
async function getVerifiedUser(userId: string): Promise<{ id: string; email: string }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, emailVerifiedAt: true },
  });
  if (!user) throw AppError.notFound('User not found', 'USER_NOT_FOUND');
  if (!user.emailVerifiedAt)
    throw AppError.forbidden('Verify your email to use invitations', 'EMAIL_NOT_VERIFIED');
  return { id: user.id, email: user.email };
}

// best effort: the invitation is already saved and the invitee sees it in the app,
// so a mail provider outage must not fail the request (same as trySendVerificationEmail).
// lang is the inviter's (their Accept-Language): the invitee's isn't known, it isn't stored
// and they may not have an account yet. People usually invite someone who speaks their language
async function trySendInvitationEmail(
  invitation: { accountId: string; email: string; role: AccountRole },
  lang: Language,
) {
  try {
    const account = await prisma.account.findUniqueOrThrow({
      where: { id: invitation.accountId },
      select: { name: true, owner: { select: { name: true, email: true } } },
    });

    const { subject, html } = invitationEmail(
      {
        link: new URL('/invitations', env.FRONTEND_DOMAIN).toString(),
        inviterName: account.owner.name ?? account.owner.email, // name is optional
        accountName: account.name,
        role: invitation.role,
        ttlDays: env.INVITATION_TTL_DAYS,
      },
      lang,
    );
    await sendEmail({ to: invitation.email, subject, html });
  } catch (err) {
    logger.error({ err, accountId: invitation.accountId }, 'Failed to send invitation email');
  }
}

export async function createInvitation(
  userId: string,
  accountId: string,
  data: CreateInvitationInput,
  lang: Language,
) {
  const { archived } = await assertAccountOwner(userId, accountId);
  if (archived)
    throw AppError.badRequest('Cannot invite to an archived account', 'ACCOUNT_ARCHIVED');

  const owner = await getVerifiedUser(userId);
  if (data.email === owner.email)
    throw AppError.badRequest('You cannot invite yourself', 'CANNOT_INVITE_SELF');

  const member = await prisma.accountMember.findFirst({
    where: { accountId, user: { email: data.email } },
    select: { userId: true },
  });
  if (member)
    throw AppError.conflict(
      'This user is already a member of the account',
      'INVITEE_ALREADY_MEMBER',
    );

  const expiresAt = new Date(Date.now() + env.INVITATION_TTL_DAYS * DAY_MS);

  // one invitation per email in an account (@@unique): inviting again updates the role and the deadline
  const invitation = await prisma.accountInvitation.upsert({
    where: { accountId_email: { accountId, email: data.email } },
    create: { accountId, email: data.email, role: data.role, expiresAt },
    update: { role: data.role, expiresAt },
    select: invitationSelect,
  });

  // sent on a repeat invitation too: it works as a reminder with the new role and deadline
  await trySendInvitationEmail(invitation, lang);
  return invitation;
}

export async function getAccountInvitations(userId: string, accountId: string) {
  await assertAccountOwner(userId, accountId);
  return prisma.accountInvitation.findMany({
    where: { accountId, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
    select: invitationSelect,
  });
}

// the pending invitations from all of the user's own accounts at once, so the client doesn't ask every account.
// Archived accounts are left out: their invitations can't be accepted (acceptInvitation cancels them),
// and the ones nobody tried to accept show up again when the account is unarchived
export async function getSentInvitations(userId: string) {
  return prisma.accountInvitation.findMany({
    where: {
      account: { ownerId: userId, archived: false },
      expiresAt: { gt: new Date() },
    },
    select: {
      id: true,
      email: true,
      role: true,
      expiresAt: true,
      createdAt: true,
      // the account id is also what DELETE /accounts/:id/invitations/:invitationId needs
      account: {
        select: { id: true, name: true, type: true, currency: true, icon: true, color: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function cancelInvitation(userId: string, accountId: string, invitationId: string) {
  await assertAccountOwner(userId, accountId);

  const { count } = await prisma.accountInvitation.deleteMany({
    where: { id: invitationId, accountId },
  });
  if (count === 0) throw AppError.notFound('Invitation not found', 'INVITATION_NOT_FOUND');
}

// the invitations are found by email: the invitee may have signed up after being invited
export async function getMyInvitations(userId: string) {
  const user = await getVerifiedUser(userId);
  return prisma.accountInvitation.findMany({
    where: { email: user.email, expiresAt: { gt: new Date() } },
    select: {
      id: true,
      role: true,
      expiresAt: true,
      createdAt: true,
      // invitations to an archived account are listed too: accepting one cancels it with ACCOUNT_ARCHIVED,
      // and archived lets the client show that before the click
      account: {
        select: {
          id: true,
          name: true,
          type: true,
          currency: true,
          icon: true,
          color: true,
          archived: true,
          owner: { select: { id: true, name: true, email: true, avatarUrl: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

// deleteMany, not delete: two parallel requests may both get here, and the second one must not fail with P2025.
// A separate query, not inside the $transaction below: the throw that follows it would roll the delete back
async function dropInvitation(invitationId: string) {
  await prisma.accountInvitation.deleteMany({ where: { id: invitationId } });
}

export async function acceptInvitation(userId: string, invitationId: string) {
  const user = await getVerifiedUser(userId);

  const invitation = await prisma.accountInvitation.findFirst({
    // someone else's or an expired invitation is 404, so the response doesn't reveal it exists
    where: { id: invitationId, email: user.email, expiresAt: { gt: new Date() } },
    select: {
      id: true,
      accountId: true,
      role: true,
      account: {
        select: {
          ownerId: true,
          archived: true,
          members: { where: { userId }, select: { userId: true } },
        },
      },
    },
  });
  if (!invitation) throw AppError.notFound('Invitation not found', 'INVITATION_NOT_FOUND');

  // an archived account takes no new members, and the invitation is canceled so nobody can accept it later
  if (invitation.account.archived) {
    await dropInvitation(invitation.id);
    throw AppError.badRequest(
      'The account is archived, the invitation was canceled',
      'ACCOUNT_ARCHIVED',
    );
  }

  // createInvitation rules both out, but the user could change their email to the invited one afterwards.
  // The invitation can never be accepted then, so it is canceled too
  if (invitation.account.ownerId === userId || invitation.account.members.length > 0) {
    await dropInvitation(invitation.id);
    throw AppError.conflict(
      'You already have access to this account, the invitation was canceled',
      'ALREADY_HAS_ACCESS',
    );
  }

  // both or neither: a member without a deleted invitation could accept it again (P2002), and a deleted
  // invitation without a member would lose the access. delete fails with P2025 if the invitation
  // was declined or canceled in between, and that rolls the new member back
  try {
    await prisma.$transaction([
      prisma.accountMember.create({
        data: { accountId: invitation.accountId, userId, role: invitation.role },
      }),
      prisma.accountInvitation.delete({ where: { id: invitation.id } }),
    ]);
  } catch (err) {
    // a parallel request got here first. errorHandler would answer with the generic NOT_FOUND / CONFLICT,
    // so they're turned into the same codes as the checks above
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      // declined or canceled in between
      if (err.code === 'P2025')
        throw AppError.notFound('Invitation not found', 'INVITATION_NOT_FOUND');
      // the same user accepted it in another request: the member row already exists
      if (err.code === 'P2002')
        throw AppError.conflict('You already have access to this account', 'ALREADY_HAS_ACCESS');
    }
    throw err;
  }

  // the client can open the account right away, in the same shape as GET /accounts/:id
  return getAccountById(userId, invitation.accountId);
}

export async function declineInvitation(userId: string, invitationId: string) {
  const user = await getVerifiedUser(userId);

  // expiresAt isn't checked: declining an expired invitation just deletes it before the cron does
  const { count } = await prisma.accountInvitation.deleteMany({
    where: { id: invitationId, email: user.email },
  });
  if (count === 0) throw AppError.notFound('Invitation not found', 'INVITATION_NOT_FOUND');
}
