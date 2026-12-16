import { env } from '../config/env.js';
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

    console.log(
        `[cleanup] removed ${tokens.count} verification tokens, ${resetTokens.count} password reset tokens, ` +
            `${invitations.count} invitations, ${sessions.count} sessions`,
    );
}
