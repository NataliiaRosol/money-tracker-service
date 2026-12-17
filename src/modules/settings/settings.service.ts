import { AppError } from '../../errors/AppError.js';
import type { Language } from '../../lib/i18n.js';
import { prisma } from '../../lib/prisma.js';
import { publicUserSelect } from '../auth/auth.service.js';
import { trySendVerificationEmail } from '../auth/emailVerification.service.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import type {
  ChangeEmailInput,
  ChangePasswordInput,
  SetDefaultAccountInput,
  UpdateProfileInput,
} from './settings.schema.js';

// passwordHash is only for verifyCurrentPassword: callers split it off before returning the user
async function findUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { ...publicUserSelect, passwordHash: true },
  });
  // requireAuth already checked the session, but the user could be deleted in between
  if (!user) throw AppError.notFound('User not found', 'USER_NOT_FOUND');
  return user;
}

// re-auth for sensitive changes: an access token alone (e.g. from an unattended open tab)
// must not be enough to take over the account by changing its email or password
async function verifyCurrentPassword(passwordHash: string | null, password: string) {
  // passwordHash === null — signed up via Google, there is no password to check
  if (!passwordHash)
    throw AppError.badRequest('Password is not set for this account', 'PASSWORD_NOT_SET');

  const isValid = await verifyPassword(passwordHash, password);
  // 400, not 401: on 401 the client would think the access token expired and refresh / log out
  if (!isValid) throw AppError.badRequest('Current password is incorrect', 'INVALID_PASSWORD');
}

export async function updateProfile(userId: string, data: UpdateProfileInput) {
  return prisma.user.update({
    where: { id: userId },
    data: { name: data.name },
    select: publicUserSelect,
  });
}

export async function setDefaultAccount(userId: string, data: SetDefaultAccountInput) {
  if (data.accountId !== null) {
    // the FK only checks that the account exists, not whose it is
    const account = await prisma.account.findFirst({
      where: { id: data.accountId, ownerId: userId },
      select: { archived: true },
    });
    if (!account) throw AppError.notFound('Account not found', 'ACCOUNT_NOT_FOUND');
    // transactions can't be added to an archived account, so it's useless as a default
    if (account.archived)
      throw AppError.badRequest(
        'An archived account cannot be the default',
        'ARCHIVED_ACCOUNT_AS_DEFAULT',
      );
  }

  return prisma.user.update({
    where: { id: userId },
    data: { defaultAccountId: data.accountId },
    select: publicUserSelect,
  });
}

export async function changeEmail(
  userId: string,
  sessionId: string,
  data: ChangeEmailInput,
  lang: Language,
) {
  const { passwordHash, ...user } = await findUser(userId);
  // password goes first, so without it you can't probe which emails are registered
  await verifyCurrentPassword(passwordHash, data.currentPassword);

  if (data.email === user.email) return user;

  // two simultaneous requests: the second one fails on unique email (P2002) → errorHandler returns 409
  const existing = await prisma.user.findUnique({
    where: { email: data.email },
    select: { id: true },
  });
  if (existing) throw AppError.conflict('User with this email already exists', 'EMAIL_TAKEN');

  const [updated] = await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      // the new address hasn't been confirmed
      data: { email: data.email, emailVerifiedAt: null },
      select: publicUserSelect,
    }),
    // reset links sent to the old address must stop working:
    // whoever can read that inbox must not get back into the account
    prisma.passwordResetToken.deleteMany({ where: { userId } }),
    // log out every other device, like changePassword: the email is the login and the way to
    // recover the account, so changing it is just as sensitive. The current session stays
    prisma.session.updateMany({
      where: { userId, id: { not: sessionId }, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  // also invalidates links sent to the old address
  await trySendVerificationEmail(updated, lang);

  return updated;
}

export async function changePassword(userId: string, sessionId: string, data: ChangePasswordInput) {
  const { passwordHash: currentHash } = await findUser(userId);
  await verifyCurrentPassword(currentHash, data.currentPassword);
  // checked here, not in the Zod schema, so the client gets its own code instead of VALIDATION_ERROR
  if (data.newPassword === data.currentPassword) {
    throw AppError.badRequest(
      'New password must be different from the current one',
      'PASSWORD_UNCHANGED',
    );
  }

  const passwordHash = await hashPassword(data.newPassword);

  // log out every other device: if the password is changed because it leaked, whoever used it
  // loses access right away (requireAuth checks the session on every request).
  // The current session stays, so the user isn't logged out of the tab they're in
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.session.updateMany({
      where: { userId, id: { not: sessionId }, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    // a pending "forgot password" link is stale now that the password was changed
    prisma.passwordResetToken.deleteMany({ where: { userId } }),
  ]);
}
