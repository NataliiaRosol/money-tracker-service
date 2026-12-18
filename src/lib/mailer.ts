import { BREVO_EMAIL_URL } from '../config/constants.js';
import { env } from '../config/env.js';
import { AppError } from '../errors/AppError.js';
import { logger } from './logger.js';

// some callers wait for the email inside a request (resend verification), so don't hang on Brevo for long
const SEND_TIMEOUT_MS = 10_000;

type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
};

export async function sendEmail({ to, subject, html }: SendEmailInput) {
  // without a Brevo key (local dev) emails are printed to the log
  if (!env.BREVO_API_KEY) {
    // info, not debug: in dev the links from these emails are needed with the default LOG_LEVEL
    logger.info({ to, subject }, `Email not sent (no BREVO_API_KEY):\n${html}`);
    return;
  }

  try {
    const res = await fetch(BREVO_EMAIL_URL, {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({
        sender: { name: env.EMAIL_FROM_NAME, email: env.EMAIL_FROM },
        to: [{ email: to }],
        subject,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    // fetch doesn't throw on 4xx/5xx; Brevo puts the reason in the body: { code, message }
    if (!res.ok) throw new Error(`Brevo responded with ${res.status}: ${await res.text()}`);
  } catch (err) {
    logger.error({ err }, 'Failed to send email via Brevo');
    throw AppError.serviceUnavailable('Failed to send email', 'EMAIL_SEND_FAILED');
  }
}
