import { APP_NAME } from '../../config/constants.js';
import { renderEmail } from '../../lib/emailLayout.js';
import type { Language } from '../../lib/i18n.js';

// satisfies Record<Language, …>: adding a language without its texts is a compile error
const texts = {
  uk: {
    subject: `Підтвердіть email — ${APP_NAME}`,
    title: 'Підтвердіть email',
    intro: `Натисніть кнопку нижче, щоб підтвердити адресу для ${APP_NAME}.`,
    button: 'Підтвердити email',
    expiry: (hours: number) =>
      `Посилання дійсне ${hours} год. Якщо ви не реєструвалися в ${APP_NAME} і не змінювали email — просто проігноруйте цей лист.`,
    fallback: 'Якщо кнопка не працює, скопіюйте посилання в браузер:',
  },
  en: {
    subject: `Confirm your email — ${APP_NAME}`,
    title: 'Confirm your email',
    intro: `Click the button below to confirm your address for ${APP_NAME}.`,
    button: 'Confirm email',
    expiry: (hours: number) =>
      `The link is valid for ${hours} h. If you didn't sign up for ${APP_NAME} or change your email, just ignore this message.`,
    fallback: "If the button doesn't work, copy the link into your browser:",
  },
} satisfies Record<Language, unknown>;

// the layout and the styles are shared by all emails: lib/emailLayout.ts
export function verificationEmail(link: string, ttlHours: number, lang: Language) {
  const t = texts[lang];
  const html = renderEmail({
    lang,
    title: t.title,
    intro: t.intro,
    button: t.button,
    link,
    note: t.expiry(ttlHours),
    fallback: t.fallback,
  });
  return { subject: t.subject, html };
}
