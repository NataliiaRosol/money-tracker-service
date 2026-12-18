import type { AccountRole } from '../../generated/prisma/enums.js';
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
    subject: 'Вас запросили до спільного рахунку — Money Tracker',
    title: 'Запрошення до спільного рахунку',
    intro: (inviterName, accountName) =>
      `${inviterName} запрошує вас до рахунку «${accountName}» у Money Tracker.`,
    role: (roleText) => `Ваша роль — ${roleText}.`,
    roles: {
      EDITOR: 'редактор: зможете додавати й змінювати транзакції',
      VIEWER: 'глядач: зможете переглядати рахунок і транзакції',
    },
    button: 'Переглянути запрошення',
    expiry: (days) =>
      `Запрошення дійсне ${days} дн. Щоб прийняти його, увійдіть або зареєструйтеся з цією адресою email і підтвердіть її.
                  Якщо ви не чекали на це запрошення — просто проігноруйте лист.`,
    fallback: 'Якщо кнопка не працює, скопіюйте посилання в браузер:',
  },
  en: {
    subject: "You've been invited to a shared account — Money Tracker",
    title: 'Invitation to a shared account',
    intro: (inviterName, accountName) =>
      `${inviterName} invites you to the account “${accountName}” in Money Tracker.`,
    role: (roleText) => `Your role: ${roleText}.`,
    roles: {
      EDITOR: 'editor — you can add and change transactions',
      VIEWER: 'viewer — you can see the account and its transactions',
    },
    button: 'View invitation',
    expiry: (days) =>
      `The invitation is valid for ${days} ${days === 1 ? 'day' : 'days'}. To accept it, log in or sign up with this email address and confirm it.
                  If you weren't expecting this invitation, just ignore this message.`,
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

// inline styles and tables only, as in emailVerification.template.ts: many email clients strip <style>
export function invitationEmail(
  { link, inviterName, accountName, role, ttlDays }: InvitationEmailData,
  lang: Language,
) {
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
                  ${t.intro(escapeHtml(inviterName), escapeHtml(accountName))}
                  ${t.role(t.roles[role])}
                </p>
                <a href="${link}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;">
                  ${t.button}
                </a>
                <p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#71717a;">
                  ${t.expiry(ttlDays)}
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
