import { rateLimit, type Options } from 'express-rate-limit';
import { AppError } from '../errors/AppError.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// ліміт рахується по IP. Лічильники в пам'яті процесу: скидаються при рестарті
// і не спільні між кількома інстансами (для цього потрібен Redis store)
const baseOptions: Partial<Options> = {
  standardHeaders: 'draft-8', // RateLimit-* заголовки, щоб клієнт бачив ліміт і коли він скинеться
  legacyHeaders: false, // без старих X-RateLimit-*
  // віддаємо через errorHandler, щоб формат відповіді був як у всіх інших помилок
  handler: (_req, _res, next) =>
    next(AppError.tooManyRequests('Too many attempts, try again later')),
};

// рахуються тільки невдалі спроби (статус >= 400) — юзер, який просто логіниться, ліміт не витрачає,
// а перебір паролів упирається в 10 помилок за 15 хвилин
export const loginLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
});

export const registerLimiter = rateLimit({
  ...baseOptions,
  windowMs: HOUR,
  limit: 10,
});

// every successful request creates a session
export const demoLoginLimiter = rateLimit({
  ...baseOptions,
  windowMs: HOUR,
  limit: 20,
});

export const passwordCheckLimiter = rateLimit({
  ...baseOptions,
  windowMs: 15 * MINUTE,
  limit: 5,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => req.userId,
});

// every successful request sends a real email: without a limit "resend" could flood an inbox
// and burn the Resend quota. Failed ones (already verified, provider down) sent nothing, so they don't count.
// Keyed by user, so requireAuth has to run before it
export const emailSendLimiter = rateLimit({
  ...baseOptions,
  windowMs: HOUR,
  limit: 3,
  skipFailedRequests: true,
  keyGenerator: (req) => req.userId,
});

// every invitation sends an email to an address the owner typed in, so without a limit the endpoint could be
// used to spam strangers. Looser than emailSendLimiter: inviting a few people in a row is normal.
// Failed requests (not the owner, already a member) sent nothing, so they don't count. Keyed by user, after requireAuth
export const invitationSendLimiter = rateLimit({
  ...baseOptions,
  windowMs: HOUR,
  limit: 20,
  skipFailedRequests: true,
  keyGenerator: (req) => req.userId,
});

// "forgot password" is public and sends emails, so it's limited twice.
// By IP: one client can't send links to lots of different addresses
export const passwordResetIpLimiter = rateLimit({
  ...baseOptions,
  windowMs: HOUR,
  limit: 10,
});

// by email: one inbox can't be flooded from many IPs. Every request counts — the endpoint answers 204
// even for unknown emails, so success/failure means nothing here. It runs before zod, so the address
// is normalized by hand the same way as emailField, otherwise "A@x.com" and "a@x.com" would be separate keys
export const passwordResetEmailLimiter = rateLimit({
  ...baseOptions,
  windowMs: HOUR,
  limit: 3,
  keyGenerator: (req) =>
    String(req.body?.email ?? '')
      .trim()
      .toLowerCase(),
});
