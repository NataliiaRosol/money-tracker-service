import { Router } from 'express';
import {
  getAccountMembersController,
  removeMemberController,
  updateMemberRoleController,
} from './member.controller.js';

// /accounts/:id/members, mounted in account.routes.ts.
// mergeParams: without it req.params has only this router's own params, so :id of the account would be missing
export const memberRouter = Router({ mergeParams: true });

memberRouter.get('/', getAccountMembersController);
memberRouter.patch('/:userId', updateMemberRoleController);
memberRouter.delete('/:userId', removeMemberController);
