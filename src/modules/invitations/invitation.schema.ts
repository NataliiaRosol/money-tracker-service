import { z } from 'zod';
import { AccountRole } from '../../generated/prisma/enums.js';
import { emailField } from '../auth/auth.schemas.js';

// POST /accounts/:id/invitations — body
// emailField lowercases and trims the same way as registration does,
// so the invitation is found by the email the invitee logs in with
export const createInvitationSchema = z.object({
    email: emailField,
    // AccountRole has no OWNER: the owner is Account.ownerId, so only EDITOR or VIEWER can be given
    role: z.enum(AccountRole).meta({ description: 'EDITOR adds and changes transactions, VIEWER only reads', example: 'EDITOR' }),
});

// /accounts/:id/invitations/:invitationId — params
// id is the account, as in the other /accounts/:id routes
export const accountInvitationParamsSchema = z.object({
    id: z.uuid(),
    invitationId: z.uuid(),
});

// /invitations/:id/accept, /invitations/:id/decline — params
export const invitationIdParamsSchema = z.object({
    id: z.uuid(),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
