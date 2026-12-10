import type { Language } from '../../lib/i18n.js';

// satisfies Record<Language, …>: adding a language without its texts is a compile error
const texts = {
    uk: {
        subject: 'Підтвердіть email — Money Tracker',
        title: 'Підтвердіть email',
        intro: 'Натисніть кнопку нижче, щоб підтвердити адресу для Money Tracker.',
        button: 'Підтвердити email',
        expiry: (hours: number) =>
            `Посилання дійсне ${hours} год. Якщо ви не реєструвалися в Money Tracker і не змінювали email — просто проігноруйте цей лист.`,
        fallback: 'Якщо кнопка не працює, скопіюйте посилання в браузер:',
    },
    en: {
        subject: 'Confirm your email — Money Tracker',
        title: 'Confirm your email',
        intro: 'Click the button below to confirm your address for Money Tracker.',
        button: 'Confirm email',
        expiry: (hours: number) =>
            `The link is valid for ${hours} h. If you didn't sign up for Money Tracker or change your email, just ignore this message.`,
        fallback: "If the button doesn't work, copy the link into your browser:",
    },
} satisfies Record<Language, unknown>;

// inline styles and tables only: many email clients strip <style> and don't support flex/grid.
// `link` is our own URL (frontend origin + base64url token), so it needs no HTML escaping
export function verificationEmail(link: string, ttlHours: number, lang: Language) {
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
                  ${t.expiry(ttlHours)}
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
