import { APP_NAME } from '../../config/constants.js';
import { renderEmail } from '../../lib/emailLayout.js';
import type { Language } from '../../lib/i18n.js';

// satisfies Record<Language, …>: adding a language without its texts is a compile error
const texts = {
  uk: {
    subject: `Відновлення паролю — ${APP_NAME}`,
    title: 'Відновлення паролю',
    intro: `Ми отримали запит на зміну паролю до ${APP_NAME}. Натисніть кнопку нижче, щоб задати новий пароль.`,
    button: 'Задати новий пароль',
    expiry: (minutes: number) =>
      `Посилання дійсне ${minutes} хв і спрацює лише один раз. Після зміни паролю ви вийдете з акаунта на всіх пристроях. ` +
      'Якщо ви не надсилали цей запит — просто проігноруйте лист, ваш пароль не зміниться.',
    fallback: 'Якщо кнопка не працює, скопіюйте посилання в браузер:',
  },
  en: {
    subject: `Password reset — ${APP_NAME}`,
    title: 'Password reset',
    intro: `We received a request to change your ${APP_NAME} password. Click the button below to set a new one.`,
    button: 'Set a new password',
    expiry: (minutes: number) =>
      `The link is valid for ${minutes} min and works only once. After the password is changed, you will be logged out on all devices. ` +
      "If you didn't make this request, just ignore this message — your password won't change.",
    fallback: "If the button doesn't work, copy the link into your browser:",
  },
} satisfies Record<Language, unknown>;

// the layout and the styles are shared by all emails: lib/emailLayout.ts
export function passwordResetEmail(link: string, ttlMinutes: number, lang: Language) {
  const t = texts[lang];
  const html = renderEmail({
    lang,
    title: t.title,
    intro: t.intro,
    button: t.button,
    link,
    note: t.expiry(ttlMinutes),
    fallback: t.fallback,
  });
  return { subject: t.subject, html };
}
