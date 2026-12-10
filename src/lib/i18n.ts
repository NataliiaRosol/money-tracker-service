// email language comes from the request, not from the DB: the frontend keeps the chosen
// language in localStorage and sends it as Accept-Language (the browser's own value is the fallback).
// Every email we send is a reply to a user's request, so the request always carries it
export const SUPPORTED_LANGUAGES = ['uk', 'en'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

// languages whose speakers get Ukrainian emails; everyone else gets English
export const UKRAINIAN_FOR = ['uk', 'ru'] as const;
export const FALLBACK_LANGUAGE: Language = 'en';

// "ru-RU,ru;q=0.9,en;q=0.8" → 'uk', "de-DE,de;q=0.9" → 'en'.
// Only the user's top choice counts (highest q; equal q → first in the header), region is ignored.
// "de,uk;q=0.5" → 'en': the user prefers German, Ukrainian is just a backup for them.
// Missing header, '*' or anything else → English
export function resolveLanguage(header: string | undefined): Language {
    if (!header) return FALLBACK_LANGUAGE;

    const top = header
        .split(',')
        .map((part, index) => {
            const [tag = '', ...params] = part.trim().split(';');
            const qParam = params.find((p) => p.trim().startsWith('q='));
            const q = qParam ? Number(qParam.trim().slice(2)) : 1;
            return { code: tag.trim().toLowerCase().split('-')[0] ?? '', q: Number.isNaN(q) ? 0 : q, index };
        })
        .filter((c) => c.code && c.code !== '*' && c.q > 0)
        .sort((a, b) => b.q - a.q || a.index - b.index)[0];

    return top && (UKRAINIAN_FOR as readonly string[]).includes(top.code) ? 'uk' : FALLBACK_LANGUAGE;
}
