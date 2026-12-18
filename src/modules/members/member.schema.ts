import { z } from 'zod';
import { AccountRole } from '../../generated/prisma/enums.js';

// /accounts/:id/members/:userId — params
// id is the account, as in the other /accounts/:id routes; userId is the member
export const memberParamsSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
});

// PATCH /accounts/:id/members/:userId — body
// AccountRole has no OWNER: ownership can't be handed over this way
export const updateMemberSchema = z.object({
  role: z.enum(AccountRole).meta({
    description: 'EDITOR adds and changes transactions, VIEWER only reads',
    example: 'VIEWER',
  }),
});

export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
