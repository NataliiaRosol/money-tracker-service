import type { AccountRole } from '../../generated/prisma/enums.js';

// account and owner names are typed by users: without escaping, a name like <a href="…">…</a>
// would become real markup in the email. The link is our own URL, so it needs no escaping
const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escapeHtml(text: string) {
    return text.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]!);
}

// Record over AccountRole: a new role in the enum won't compile until it gets a text here
const ROLE_TEXT: Record<AccountRole, string> = {
    EDITOR: 'редактор: зможете додавати й змінювати транзакції',
    VIEWER: 'глядач: зможете переглядати рахунок і транзакції',
};

type InvitationEmailData = {
    link: string;
    inviterName: string;
    accountName: string;
    role: AccountRole;
    ttlDays: number;
};

// inline styles and tables only, as in emailVerification.template.ts: many email clients strip <style>
export function invitationEmailHtml({ link, inviterName, accountName, role, ttlDays }: InvitationEmailData) {
    return `<!doctype html>
<html lang="uk">
  <body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:8px;">
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 16px;font-size:22px;">Запрошення до спільного рахунку</h1>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.5;">
                  ${escapeHtml(inviterName)} запрошує вас до рахунку «${escapeHtml(accountName)}» у Money Tracker.
                  Ваша роль — ${ROLE_TEXT[role]}.
                </p>
                <a href="${link}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;">
                  Переглянути запрошення
                </a>
                <p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#71717a;">
                  Запрошення дійсне ${ttlDays} дн. Щоб прийняти його, увійдіть або зареєструйтеся з цією адресою email і підтвердіть її.
                  Якщо ви не чекали на це запрошення — просто проігноруйте лист.
                </p>
                <p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#a1a1aa;word-break:break-all;">
                  Якщо кнопка не працює, скопіюйте посилання в браузер:<br>${link}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
