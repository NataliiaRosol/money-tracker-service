import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { categoryRouter } from '../modules/categories/category.routes.js';
import { authRouter } from '../modules/auth/auth.routes.js';
import { requireAuth } from '../middlewares/requireAuth.js';
import { accountRouter } from '../modules/accounts/account.routes.js';
import { transactionsRouter } from '../modules/transactions/transactions.routes.js';
import { settingsRouter } from '../modules/settings/settings.routes.js';
import { invitationRouter } from '../modules/invitations/invitation.routes.js';
import { ratesRouter } from '../modules/rates/rates.routes.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/categories', requireAuth, categoryRouter);
apiRouter.use('/accounts', requireAuth, accountRouter);
apiRouter.use('/transactions', requireAuth, transactionsRouter);
apiRouter.use('/settings', requireAuth, settingsRouter);
apiRouter.use('/invitations', requireAuth, invitationRouter);
apiRouter.use('/rates', requireAuth, ratesRouter);
