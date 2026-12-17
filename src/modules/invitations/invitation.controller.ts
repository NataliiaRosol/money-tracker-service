import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  accountInvitationSchema,
  incomingInvitationSchema,
  sentInvitationSchema,
} from './invitation.docs.js';
import { accountDetailsSchema } from '../accounts/account.docs.js';
import { sendOk } from '../../lib/respond.js';
import { accountIdParamsSchema } from '../accounts/account.schema.js';
import {
  accountInvitationParamsSchema,
  createInvitationSchema,
  invitationIdParamsSchema,
} from './invitation.schema.js';
import {
  acceptInvitation,
  cancelInvitation,
  createInvitation,
  declineInvitation,
  getAccountInvitations,
  getMyInvitations,
  getSentInvitations,
} from './invitation.service.js';

// /accounts/:id/invitations — the owner's side

export async function createInvitationController(req: Request, res: Response) {
  const { id } = accountIdParamsSchema.parse(req.params);
  const data = createInvitationSchema.parse(req.body);
  const invitation = await createInvitation(req.userId, id, data, req.language);
  sendOk(res, 201, accountInvitationSchema, invitation);
}

export async function getAccountInvitationsController(req: Request, res: Response) {
  const { id } = accountIdParamsSchema.parse(req.params);
  const invitations = await getAccountInvitations(req.userId, id);
  sendOk(res, 200, z.array(accountInvitationSchema), invitations);
}

export async function cancelInvitationController(req: Request, res: Response) {
  const { id, invitationId } = accountInvitationParamsSchema.parse(req.params);
  await cancelInvitation(req.userId, id, invitationId);
  res.status(204).send();
}

// /invitations — the invitee's side, and /invitations/sent — the owner's, across all their accounts

export async function getMyInvitationsController(req: Request, res: Response) {
  const invitations = await getMyInvitations(req.userId);
  sendOk(res, 200, z.array(incomingInvitationSchema), invitations);
}

export async function getSentInvitationsController(req: Request, res: Response) {
  const invitations = await getSentInvitations(req.userId);
  sendOk(res, 200, z.array(sentInvitationSchema), invitations);
}

export async function acceptInvitationController(req: Request, res: Response) {
  const { id } = invitationIdParamsSchema.parse(req.params);
  const account = await acceptInvitation(req.userId, id);
  sendOk(res, 200, accountDetailsSchema, account);
}

export async function declineInvitationController(req: Request, res: Response) {
  const { id } = invitationIdParamsSchema.parse(req.params);
  await declineInvitation(req.userId, id);
  res.status(204).send();
}
