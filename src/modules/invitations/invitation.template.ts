import { APP_NAME } from '../../config/constants.js';
import type { AccountRole } from '../../generated/prisma/enums.js';
import { emphasis, renderEmail } from '../../lib/emailLayout.js';
import type { Language } from '../../lib/i18n.js';

// account and owner names are typed by users: without escaping, a name like <a href="…">…</a>
// would become real markup in the email. The link is our own URL, so it needs no escaping
const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]!);
}

type InvitationTexts = {
  subject: string;
  title: string;
  intro: (inviterName: string, accountName: string) => string;
  role: (roleText: string) => string;
  roles: Record<AccountRole, string>;
  button: string;
  expiry: (days: number) => string;
  fallback: string;
};

// a type instead of `satisfies Record<Language, unknown>` as in the other templates: it also checks that
// every language has a text for every role, so a new role or language won't compile until it gets one
const texts: Record<Language, InvitationTexts> = {
  uk: {
    // fixed subject: user-typed names stay out of the email headers
    subject: `Вас запросили до спільного рахунку — ${APP_NAME}`,
    title: 'Запрошення до спільного рахунку',
    intro: (inviterName, accountName) =>
      `${inviterName} запрошує вас до рахунку «${accountName}» у ${APP_NAME}.`,
    role: (roleText) => `Ваша роль — ${roleText}.`,
    roles: {
      EDITOR: 'редактор: зможете додавати й змінювати транзакції',
      VIEWER: 'глядач: зможете переглядати рахунок і транзакції',
    },
    button: 'Переглянути запрошення',
    expiry: (days) =>
      `Запрошення дійсне ${days} дн. Щоб прийняти його, увійдіть або зареєструйтеся з цією адресою email і підтвердіть її. ` +
      'Якщо ви не чекали на це запрошення — просто проігноруйте лист.',
    fallback: 'Якщо кнопка не працює, скопіюйте посилання в браузер:',
  },
  en: {
    subject: `You've been invited to a shared account — ${APP_NAME}`,
    title: 'Invitation to a shared account',
    intro: (inviterName, accountName) =>
      `${inviterName} invites you to the account “${accountName}” in ${APP_NAME}.`,
    role: (roleText) => `Your role: ${roleText}.`,
    roles: {
      EDITOR: 'editor — you can add and change transactions',
      VIEWER: 'viewer — you can see the account and its transactions',
    },
    button: 'View invitation',
    expiry: (days) =>
      `The invitation is valid for ${days} ${days === 1 ? 'day' : 'days'}. To accept it, log in or sign up with this email address and confirm it. ` +
      "If you weren't expecting this invitation, just ignore this message.",
    fallback: "If the button doesn't work, copy the link into your browser:",
  },
};

type InvitationEmailData = {
  link: string;
  inviterName: string;
  accountName: string;
  role: AccountRole;
  ttlDays: number;
};

// the layout and the styles are shared by all emails: lib/emailLayout.ts
export function invitationEmail(
  { link, inviterName, accountName, role, ttlDays }: InvitationEmailData,
  lang: Language,
) {
  const t = texts[lang];
  const intro = t.intro(emphasis(escapeHtml(inviterName)), emphasis(escapeHtml(accountName)));
  const html = renderEmail({
    lang,
    title: t.title,
    intro: `${intro} ${t.role(t.roles[role])}`,
    button: t.button,
    link,
    note: t.expiry(ttlDays),
    fallback: t.fallback,
  });
  return { subject: t.subject, html };
}
