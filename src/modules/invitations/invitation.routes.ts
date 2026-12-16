import { Router } from "express";
import { invitationSendLimiter } from "../../middlewares/rateLimit.js";
import {
    acceptInvitationController,
    cancelInvitationController,
    createInvitationController,
    declineInvitationController,
    getAccountInvitationsController,
    getMyInvitationsController,
} from "./invitation.controller.js";

// /accounts/:id/invitations, mounted in account.routes.ts.
// mergeParams: without it req.params has only this router's own params, so :id of the account would be missing
export const accountInvitationRouter = Router({ mergeParams: true });

accountInvitationRouter.post("/", invitationSendLimiter, createInvitationController);
accountInvitationRouter.get("/", getAccountInvitationsController);
accountInvitationRouter.delete("/:invitationId", cancelInvitationController);

// /invitations: the current user's incoming invitations
export const invitationRouter = Router();

invitationRouter.get("/", getMyInvitationsController);
invitationRouter.post("/:id/accept", acceptInvitationController);
invitationRouter.post("/:id/decline", declineInvitationController);
