import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../../../src/lib/prisma.js';
import {
  acceptInvitation,
  createInvitation,
} from '../../../../src/modules/invitations/invitation.service.js';
import { resetDb } from '../../helpers/db.js';
import { createAccount } from '../../helpers/scene.js';

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

async function expectError(promise: Promise<unknown>, statusCode: number, code: string) {
  await expect(promise).rejects.toMatchObject({ statusCode, code });
}

async function setup({ ownerVerified = true, inviteeVerified = true } = {}) {
  const verifiedAt = (verified: boolean) => (verified ? new Date('2026-12-01') : null);
  const owner = await prisma.user.create({
    data: { email: 'owner@test.com', emailVerifiedAt: verifiedAt(ownerVerified) },
  });
  const invitee = await prisma.user.create({
    data: { email: 'anna@test.com', emailVerifiedAt: verifiedAt(inviteeVerified) },
  });
  const account = await createAccount(owner.id);
  return { owner, invitee, account };
}

const invite = (ownerId: string, accountId: string, email = 'anna@test.com') =>
  createInvitation(ownerId, accountId, { email, role: 'VIEWER' }, 'en');

const invitationCount = () => prisma.accountInvitation.count();

describe('createInvitation', () => {
  it('invites a user by email', async () => {
    const { owner, account } = await setup();
    const invitation = await invite(owner.id, account.id);
    expect(invitation).toMatchObject({ email: 'anna@test.com', role: 'VIEWER' });
  });

  it('does not let the owner invite themselves', async () => {
    const { owner, account } = await setup();
    await expectError(invite(owner.id, account.id, 'owner@test.com'), 400, 'CANNOT_INVITE_SELF');
  });

  it("requires the owner's email to be verified", async () => {
    const { owner, account } = await setup({ ownerVerified: false });
    await expectError(invite(owner.id, account.id), 403, 'EMAIL_NOT_VERIFIED');
  });

  it('rejects a user who is already a member', async () => {
    const { owner, invitee, account } = await setup();
    await prisma.accountMember.create({
      data: { accountId: account.id, userId: invitee.id, role: 'EDITOR' },
    });
    await expectError(invite(owner.id, account.id), 409, 'INVITEE_ALREADY_MEMBER');
  });

  it('does not invite to an archived account', async () => {
    const { owner } = await setup();
    const archived = await createAccount(owner.id, { archived: true });
    await expectError(invite(owner.id, archived.id), 400, 'ACCOUNT_ARCHIVED');
  });
});

describe('acceptInvitation', () => {
  it('makes the invitee a member with the invited role and removes the invitation', async () => {
    const { owner, invitee, account } = await setup();
    const invitation = await invite(owner.id, account.id);

    const result = await acceptInvitation(invitee.id, invitation.id);
    expect(result).toMatchObject({ id: account.id, role: 'VIEWER' });
    expect(await invitationCount()).toBe(0);
  });

  it("requires the invitee's email to be verified and keeps the invitation", async () => {
    const { owner, invitee, account } = await setup({ inviteeVerified: false });
    const invitation = await invite(owner.id, account.id);

    await expectError(acceptInvitation(invitee.id, invitation.id), 403, 'EMAIL_NOT_VERIFIED');
    expect(await invitationCount()).toBe(1);
  });

  it('cancels the invitation to an archived account', async () => {
    const { owner, invitee, account } = await setup();
    const invitation = await invite(owner.id, account.id);
    await prisma.account.update({ where: { id: account.id }, data: { archived: true } });

    await expectError(acceptInvitation(invitee.id, invitation.id), 400, 'ACCOUNT_ARCHIVED');
    expect(await invitationCount()).toBe(0);
    expect(await prisma.accountMember.count()).toBe(0);
  });

  // a member changed their email to the invited one after the invitation was sent
  it('cancels the invitation when the user already has access', async () => {
    const { owner, invitee, account } = await setup();
    await prisma.accountMember.create({
      data: { accountId: account.id, userId: invitee.id, role: 'VIEWER' },
    });
    const invitation = await invite(owner.id, account.id, 'new@test.com');
    await prisma.user.update({ where: { id: invitee.id }, data: { email: 'new@test.com' } });

    await expectError(acceptInvitation(invitee.id, invitation.id), 409, 'ALREADY_HAS_ACCESS');
    expect(await invitationCount()).toBe(0);
  });
});
