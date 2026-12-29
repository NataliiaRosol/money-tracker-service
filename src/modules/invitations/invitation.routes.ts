import { Router } from 'express';
import { forbidDemo } from '../../middlewares/forbidDemo.js';
import { invitationSendLimiter } from '../../middlewares/rateLimit.js';
import {
  acceptInvitationController,
  cancelInvitationController,
  createInvitationController,
  declineInvitationController,
  getAccountInvitationsController,
  getMyInvitationsController,
  getSentInvitationsController,
} from './invitation.controller.js';

// /accounts/:id/invitations, mounted in account.routes.ts.
// mergeParams: without it req.params has only this router's own params, so :id of the account would be missing
export const accountInvitationRouter = Router({ mergeParams: true });

accountInvitationRouter.post('/', forbidDemo, invitationSendLimiter, createInvitationController);
accountInvitationRouter.get('/', getAccountInvitationsController);
accountInvitationRouter.delete('/:invitationId', cancelInvitationController);

// /invitations: the current user's incoming invitations,
// /invitations/sent: the ones they sent from all their own accounts
export const invitationRouter = Router();

invitationRouter.get('/', getMyInvitationsController);
invitationRouter.get('/sent', getSentInvitationsController);
invitationRouter.post('/:id/accept', forbidDemo, acceptInvitationController);
invitationRouter.post('/:id/decline', forbidDemo, declineInvitationController);
