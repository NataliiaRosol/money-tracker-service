import type { Request, Response } from 'express';
import { z } from 'zod';
import { memberSchema } from './member.docs.js';
import { sendOk } from '../../lib/respond.js';
import { accountIdParamsSchema } from '../accounts/account.schema.js';
import { memberParamsSchema, updateMemberSchema } from './member.schema.js';
import { getAccountMembers, removeMember, updateMemberRole } from './member.service.js';

export async function getAccountMembersController(req: Request, res: Response) {
  const { id } = accountIdParamsSchema.parse(req.params);
  const members = await getAccountMembers(req.userId, id);
  sendOk(res, 200, z.array(memberSchema), members);
}

export async function updateMemberRoleController(req: Request, res: Response) {
  const { id, userId } = memberParamsSchema.parse(req.params);
  const data = updateMemberSchema.parse(req.body);
  const member = await updateMemberRole(req.userId, id, userId, data);
  sendOk(res, 200, memberSchema, member);
}

export async function removeMemberController(req: Request, res: Response) {
  const { id, userId } = memberParamsSchema.parse(req.params);
  await removeMember(req.userId, id, userId);
  res.status(204).send();
}
