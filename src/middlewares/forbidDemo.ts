import type { RequestHandler } from 'express';
import { AppError } from '../errors/AppError.js';

// the demo user is shared by all visitors. Goes after requireAuth
export const forbidDemo: RequestHandler = (req, _res, next) => {
  if (req.isDemo) throw AppError.forbidden('Not available for the demo user', 'DEMO_RESTRICTED');
  next();
};
