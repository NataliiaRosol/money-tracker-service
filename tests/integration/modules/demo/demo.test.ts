import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../../src/app.js';
import { DEMO_USER_EMAIL, DEMO_USER_ID } from '../../../../src/config/constants.js';
import { env } from '../../../../src/config/env.js';
import { prisma } from '../../../../src/lib/prisma.js';
import { requestPasswordReset } from '../../../../src/modules/auth/passwordReset.service.js';
import { resetDemoUser } from '../../../../src/modules/demo/demo.service.js';
import { resetDb } from '../../helpers/db.js';
import { createAccount, createCategory, insertTransaction } from '../../helpers/scene.js';

const app = createApp();

beforeEach(async () => {
  await resetDb();
  env.DEMO_ENABLED = true;
});
afterAll(() => prisma.$disconnect());

async function loginDemo() {
  const res = await request(app).post('/api/auth/demo').expect(200);
  return `Bearer ${res.body.data.accessToken}`;
}

const countDemoData = async () => ({
  accounts: await prisma.account.count({ where: { ownerId: DEMO_USER_ID } }),
  categories: await prisma.category.count({ where: { userId: DEMO_USER_ID } }),
  transactions: await prisma.transaction.count({ where: { account: { ownerId: DEMO_USER_ID } } }),
});

describe('demo login', () => {
  it('logs in without a password and shows the seeded data', async () => {
    await resetDemoUser();
    const auth = await loginDemo();

    const me = await request(app).get('/api/auth/me').set('Authorization', auth).expect(200);
    expect(me.body.data).toMatchObject({ email: DEMO_USER_EMAIL, isDemo: true });
    expect(me.body.data.defaultAccountId).not.toBeNull();

    const list = await request(app).get('/api/transactions').set('Authorization', auth).expect(200);
    expect(list.body.meta.total).toBeGreaterThan(50);
  });

  it('is unavailable when turned off or not created yet', async () => {
    const notCreated = await request(app).post('/api/auth/demo').expect(404);
    expect(notCreated.body.error.code).toBe('DEMO_UNAVAILABLE');

    await resetDemoUser();
    env.DEMO_ENABLED = false;
    await request(app).post('/api/auth/demo').expect(404);
  });
});

describe('resetDemoUser', () => {
  it("removes visitors' changes, keeps the session and other users' data", async () => {
    await resetDemoUser();
    const initial = await countDemoData();
    const auth = await loginDemo();

    const account = await createAccount(DEMO_USER_ID);
    const category = await createCategory(DEMO_USER_ID);
    await insertTransaction(account.id, category.id, DEMO_USER_ID);
    const other = await prisma.user.create({ data: { email: 'anna@test.com' } });
    await createAccount(other.id);

    await resetDemoUser();

    expect(await countDemoData()).toEqual(initial);
    expect(await prisma.account.count({ where: { ownerId: other.id } })).toBe(1);
    await request(app).get('/api/auth/me').set('Authorization', auth).expect(200);
  });

  it('does not duplicate data when two resets run at once', async () => {
    await resetDemoUser();
    const initial = await countDemoData();
    await Promise.all([resetDemoUser(), resetDemoUser()]);
    expect(await countDemoData()).toEqual(initial);
  });
});

describe('demo restrictions', () => {
  it.each([
    ['patch', '/api/settings/email'],
    ['patch', '/api/settings/password'],
    ['post', `/api/accounts/${DEMO_USER_ID}/invitations`],
    ['post', `/api/invitations/${DEMO_USER_ID}/accept`],
    ['post', `/api/invitations/${DEMO_USER_ID}/decline`],
  ] as const)('forbids %s %s', async (method, path) => {
    await resetDemoUser();
    const auth = await loginDemo();
    const res = await request(app)[method](path).set('Authorization', auth).send({}).expect(403);
    expect(res.body.error.code).toBe('DEMO_RESTRICTED');
  });

  it('does not create a password reset link', async () => {
    await resetDemoUser();
    await requestPasswordReset(DEMO_USER_EMAIL, 'en');
    await new Promise((resolve) => setTimeout(resolve, 200)); // the link is created in the background
    expect(await prisma.passwordResetToken.count()).toBe(0);
  });
});
