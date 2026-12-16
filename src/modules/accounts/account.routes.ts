import { Router } from 'express';
import {
  createAccountController,
  deleteAccountController,
  getAccountCategoriesController,
  getAccountController,
  getAccountsController,
  getTotalBalanceController,
  updateAccountController,
} from './account.controller.js';
import { accountInvitationRouter } from '../invitations/invitation.routes.js';
import { memberRouter } from '../members/member.routes.js';

export const accountRouter = Router();

accountRouter.get('/', getAccountsController);
accountRouter.post('/', createAccountController);
accountRouter.get('/total', getTotalBalanceController);
// accountRouter.post("/:id", updateAccountBalanceController);
accountRouter.get('/:id', getAccountController);
accountRouter.get('/:id/categories', getAccountCategoriesController);
accountRouter.patch('/:id', updateAccountController);
accountRouter.delete('/:id', deleteAccountController);

// sharing: these routers are created with mergeParams, so they see :id
accountRouter.use('/:id/invitations', accountInvitationRouter);
accountRouter.use('/:id/members', memberRouter);
