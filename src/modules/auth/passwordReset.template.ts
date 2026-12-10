import type { Language } from '../../lib/i18n.js';

// satisfies Record<Language, …>: adding a language without its texts is a compile error
const texts = {
    uk: {
        subject: 'Відновлення паролю — Money Tracker',
        title: 'Відновлення паролю',
        intro: 'Ми отримали запит на зміну паролю до Money Tracker. Натисніть кнопку нижче, щоб задати новий пароль.',
        button: 'Задати новий пароль',
        expiry: (minutes: number) =>
            `Посилання дійсне ${minutes} хв і спрацює лише один раз. Після зміни паролю ви вийдете з акаунта на всіх пристроях.
                  Якщо ви не надсилали цей запит — просто проігноруйте лист, ваш пароль не зміниться.`,
        fallback: 'Якщо кнопка не працює, скопіюйте посилання в браузер:',
    },
    en: {
        subject: 'Password reset — Money Tracker',
        title: 'Password reset',
        intro: 'We received a request to change your Money Tracker password. Click the button below to set a new one.',
        button: 'Set a new password',
        expiry: (minutes: number) =>
            `The link is valid for ${minutes} min and works only once. After the password is changed, you will be logged out on all devices.
                  If you didn't make this request, just ignore this message — your password won't change.`,
        fallback: "If the button doesn't work, copy the link into your browser:",
    },
} satisfies Record<Language, unknown>;

// same layout as emailVerification.template.ts: inline styles and tables only.
// `link` is our own URL (frontend origin + base64url token), so it needs no HTML escaping
export function passwordResetEmail(link: string, ttlMinutes: number, lang: Language) {
    const t = texts[lang];
    const html = `<!doctype html>
<html lang="${lang}">
  <body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:8px;">
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 16px;font-size:22px;">${t.title}</h1>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.5;">
                  ${t.intro}
                </p>
                <a href="${link}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;">
                  ${t.button}
                </a>
                <p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#71717a;">
                  ${t.expiry(ttlMinutes)}
                </p>
                <p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#a1a1aa;word-break:break-all;">
                  ${t.fallback}<br>${link}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
    return { subject: t.subject, html };
}
