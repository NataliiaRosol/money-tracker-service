import type { Request, Response } from "express";
import { accountIdParamsSchema } from "../accounts/account.schema.js";
import { memberParamsSchema, updateMemberSchema } from "./member.schema.js";
import { getAccountMembers, removeMember, updateMemberRole } from "./member.service.js";

export async function getAccountMembersController(req: Request, res: Response) {
    const { id } = accountIdParamsSchema.parse(req.params);
    const members = await getAccountMembers(req.userId, id);
    res.status(200).json({ success: true, data: members });
}

export async function updateMemberRoleController(req: Request, res: Response) {
    const { id, userId } = memberParamsSchema.parse(req.params);
    const data = updateMemberSchema.parse(req.body);
    const member = await updateMemberRole(req.userId, id, userId, data);
    res.status(200).json({ success: true, data: member });
}

export async function removeMemberController(req: Request, res: Response) {
    const { id, userId } = memberParamsSchema.parse(req.params);
    await removeMember(req.userId, id, userId);
    res.status(204).send();
}
