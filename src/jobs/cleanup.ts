import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export async function cleanupExpired() {
  const now = new Date();

  const tokens = await prisma.emailVerificationToken.deleteMany({
    where: { expiresAt: { lt: now } },
  });

  const resetTokens = await prisma.passwordResetToken.deleteMany({
    where: { expiresAt: { lt: now } },
  });

  // the lists already hide expired invitations (expiresAt > now), this only keeps the table from growing
  const invitations = await prisma.accountInvitation.deleteMany({
    where: { expiresAt: { lt: now } },
  });

  const sessions = await prisma.session.deleteMany({
    where: {
      OR: [
        { revokedAt: { not: null } },
        { expiresAt: { lt: now } },
        { createdAt: { lt: new Date(now.getTime() - env.SESSION_MAX_DAYS * DAY_MS) } },
      ],
    },
  });

  logger.info(
    {
      verificationTokens: tokens.count,
      passwordResetTokens: resetTokens.count,
      invitations: invitations.count,
      sessions: sessions.count,
    },
    'Cleanup: expired records removed',
  );
}
