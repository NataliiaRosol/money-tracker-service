import type { Language } from '../lib/i18n.js';

declare global {
    namespace Express {
        interface Request {
            userId: string;
            sessionId: string;
            language: Language; // set by the language middleware, see lib/i18n.ts
        }
    }
}

export { };
