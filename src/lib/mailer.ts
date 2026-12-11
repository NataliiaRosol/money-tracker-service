import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { AppError } from '../errors/AppError.js';
import { logger } from './logger.js';

// without SMTP credentials (local dev) emails are printed to the log
const transporter =
  env.SMTP_USER && env.SMTP_PASS
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_PORT === 465, // 465 = TLS from the start, 587 = STARTTLS
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      })
    : null;

type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
};

export async function sendEmail({ to, subject, html }: SendEmailInput) {
  if (!transporter) {
    // info, not debug: in dev the links from these emails are needed with the default LOG_LEVEL
    logger.info({ to, subject }, `Email not sent (no SMTP configured):\n${html}`);
    return;
  }

  // unlike Resend, nodemailer throws on failure
  try {
    await transporter.sendMail({ from: env.EMAIL_FROM, to, subject, html });
  } catch (err) {
    logger.error({ err }, 'SMTP error');
    throw AppError.serviceUnavailable('Failed to send email', 'EMAIL_SEND_FAILED');
  }
}
