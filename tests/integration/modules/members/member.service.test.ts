import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../../../src/lib/prisma.js';
import { updateMemberRole } from '../../../../src/modules/members/member.service.js';
import { resetDb } from '../../helpers/db.js';
import { setupSharedAccount } from '../../helpers/scene.js';

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('updateMemberRole', () => {
  it("changes a member's role", async () => {
    const s = await setupSharedAccount();
    const member = await updateMemberRole(s.owner.id, s.account.id, s.editor.id, {
      role: 'VIEWER',
    });
    expect(member).toMatchObject({ userId: s.editor.id, role: 'VIEWER' });
  });

  // the owner is Account.ownerId, not a member row
  it("does not change the owner's role", async () => {
    const s = await setupSharedAccount();
    await expect(
      updateMemberRole(s.owner.id, s.account.id, s.owner.id, { role: 'VIEWER' }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'OWNER_ROLE_LOCKED' });
  });
});
