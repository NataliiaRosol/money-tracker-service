import type { NextFunction, Request, Response } from 'express';
import { resolveLanguage } from '../lib/i18n.js';

// sets req.language for every request: used to pick the language of emails
export function language(req: Request, _res: Response, next: NextFunction) {
    req.language = resolveLanguage(req.get('accept-language'));
    next();
}
