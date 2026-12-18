import { APP_NAME } from '../config/constants.js';
import type { Language } from './i18n.js';

// the frontend palette: @theme in the client's src/index.css (light) and :root.dark (dark)
const light = {
  canvas: '#f7f7fb',
  card: '#ffffff',
  border: '#eae7f0', // surface
  note: '#f0eaf9', // lilac, as in the client's InfoNote
  ink: '#272339',
  muted: '#777386',
  primary: '#6f49b2',
  button: '#8b65cb', // violet, as the client's Button variant="active"
  buttonText: '#ffffff',
};

const dark: typeof light = {
  canvas: '#100d18',
  card: '#15121f',
  border: '#211e30',
  note: '#2b2540',
  ink: '#ede9f5',
  muted: '#9a94ac',
  primary: '#9b7fdb',
  button: '#b39ae8',
  buttonText: '#15121f',
};

// email clients have no web fonts: Geist and Inter (the client's fonts) only if installed, then system ones
const FONT =
  "'Geist','Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

// the line under the card, as at the bottom of the client's AuthLayout
const footer = {
  uk: 'Особисте залишається особистим.',
  en: "What's personal stays personal.",
} satisfies Record<Language, string>;

// highlights a part of the intro (an email, a name), as the client's font-medium text-ink.
// `html` goes in as is: escape user-typed text before passing it
export function emphasis(html: string) {
  return `<span class="text-ink" style="font-weight:600;color:${light.ink};">${html}</span>`;
}

type EmailLayoutInput = {
  lang: Language;
  title: string;
  // HTML: user-typed parts must be escaped by the caller
  intro: string;
  button: string;
  link: string;
  // small print in the lilac box: link lifetime, "ignore this email if…"
  note: string;
  fallback: string;
};

// Inline styles and tables only: many email clients strip <style> and don't support flex/grid.
// The <style> block is only an extra: the dark palette for clients that support prefers-color-scheme
// (Apple Mail, iOS Mail); the others (Gmail) ignore it and show the light version from the inline styles.
// `link` is our own URL (frontend origin + base64url token), so it needs no HTML escaping
export function renderEmail({
  lang,
  title,
  intro,
  button,
  link,
  note,
  fallback,
}: EmailLayoutInput) {
  const year = new Date().getFullYear();

  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <title>${title}</title>
    <style>
      @media (prefers-color-scheme: dark) {
        .bg-canvas { background-color: ${dark.canvas} !important; }
        .bg-card { background-color: ${dark.card} !important; border-color: ${dark.border} !important; }
        .bg-note { background-color: ${dark.note} !important; }
        .text-ink { color: ${dark.ink} !important; }
        .text-muted { color: ${dark.muted} !important; }
        .text-primary { color: ${dark.primary} !important; }
        .btn { background-color: ${dark.button} !important; color: ${dark.buttonText} !important; }
      }
    </style>
  </head>
  <body class="bg-canvas" style="margin:0;padding:0;background-color:${light.canvas};">
    <table role="presentation" class="bg-canvas" width="100%" cellpadding="0" cellspacing="0" bgcolor="${light.canvas}" style="background-color:${light.canvas};">
      <tr>
        <td align="center" style="padding:40px 16px;font-family:${FONT};">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;">
            <tr>
              <td align="center" class="text-primary" style="padding:0 0 24px;font-size:28px;line-height:36px;font-weight:700;color:${light.primary};">
                ${APP_NAME}
              </td>
            </tr>
            <tr>
              <td class="bg-card" bgcolor="${light.card}" style="padding:32px;background-color:${light.card};border:1px solid ${light.border};border-radius:16px;">
                <h1 class="text-ink" style="margin:0 0 12px;font-size:22px;line-height:28px;font-weight:600;color:${light.ink};">
                  ${title}
                </h1>
                <p class="text-muted" style="margin:0 0 24px;font-size:15px;line-height:22px;color:${light.muted};">
                  ${intro}
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td align="center" class="btn" bgcolor="${light.button}" style="border-radius:10px;background-color:${light.button};">
                      <a href="${link}" class="btn" style="display:block;padding:13px 24px;border-radius:10px;background-color:${light.button};color:${light.buttonText};font-size:15px;line-height:20px;font-weight:600;text-decoration:none;">
                        ${button}
                      </a>
                    </td>
                  </tr>
                  <tr>
                    <td style="height:24px;line-height:24px;font-size:0;">&nbsp;</td>
                  </tr>
                  <tr>
                    <td class="bg-note text-ink" bgcolor="${light.note}" style="padding:14px 16px;border-radius:10px;background-color:${light.note};color:${light.ink};font-size:13px;line-height:20px;">
                      ${note}
                    </td>
                  </tr>
                </table>
                <p class="text-muted" style="margin:24px 0 0;font-size:12px;line-height:18px;color:${light.muted};">
                  ${fallback}<br>
                  <a href="${link}" class="text-primary" style="color:${light.primary};word-break:break-all;">${link}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td align="center" class="text-muted" style="padding:24px 16px 0;font-size:12px;line-height:18px;color:${light.muted};">
                © ${year} ${APP_NAME} · ${footer[lang]}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
