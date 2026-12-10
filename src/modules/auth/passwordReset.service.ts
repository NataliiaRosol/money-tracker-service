import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import type { Language } from '../../lib/i18n.js';
import { sendEmail } from '../../lib/mailer.js';
import { prisma } from '../../lib/prisma.js';
import { hashPassword } from './password.js';
import { passwordResetEmail } from './passwordReset.template.js';
import { generateToken, hashToken } from './tokens.js';


const RESET_TTL_MINUTES = 60;
const INVALID_LINK = 'Invalid or expired password reset link';

type UserToReset = { id: string; email: string };

// lang is the requester's language, not stored per account: almost always the same person
async function sendPasswordResetEmail(user: UserToReset, lang: Language) {
    const token = generateToken();

    await prisma.$transaction([
        prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
        prisma.passwordResetToken.create({
            data: {
                userId: user.id,
                tokenHash: hashToken(token), // only the hash goes to the DB
                expiresAt: new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000),
            },
        }),
    ]);

    const link = new URL('/reset-password', env.FRONTEND_DOMAIN);
    link.searchParams.set('token', token);
    // display only: the frontend shows "create a password for <email>". The token alone decides whose password changes
    link.searchParams.set('email', user.email);

    const { subject, html } = passwordResetEmail(link.toString(), RESET_TTL_MINUTES, lang);
    await sendEmail({ to: user.email, subject, html });
}

export async function requestPasswordReset(email: string, lang: Language) {
    const user = await prisma.user.findUnique({
        where: { email },
        select: { id: true, email: true, isBlocked: true },
    });
    // a blocked user can't log in anyway, so a new password is useless to them.
    // passwordHash === null (signed up via Google) is allowed: owning the inbox is the proof,
    // the user just gets a password in addition to Google
    if (!user || user.isBlocked) return;

    // not awaited: sending takes a second or two, and a slower response for registered emails
    // would give them away just the same. Errors only go to the log — the response is already sent
    sendPasswordResetEmail(user, lang).catch((err) => {
        console.error('Failed to send password reset email:', err);
    });
}

export async function resetPassword(token: string, newPassword: string) {
    const tokenHash = hashToken(token);
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });

    // one error for every case, so the response doesn't reveal what exactly is wrong
    if (!record || record.expiresAt < new Date()) throw AppError.badRequest(INVALID_LINK, 'INVALID_RESET_LINK');

    // argon2 is slow on purpose — hash before the transaction so it doesn't hold a DB connection
    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction(async (tx) => {
        // the link is single-use. Delete + count is the guard against a race: of two parallel
        // requests with the same link only one deletes the row, the other one gets count 0
        const { count } = await tx.passwordResetToken.deleteMany({ where: { tokenHash } });
        if (count === 0) throw AppError.badRequest(INVALID_LINK, 'INVALID_RESET_LINK');

        await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });

        // log out everywhere (unlike changePassword, there is no "current" session to keep):
        // if someone else knew the old password, they lose access right away
        await tx.session.updateMany({
            where: { userId: record.userId, revokedAt: null },
            data: { revokedAt: new Date() },
        });
    });
}
