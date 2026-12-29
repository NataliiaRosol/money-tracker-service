import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../../src/app.js';
import { prisma } from '../../../../src/lib/prisma.js';
import { hashPassword } from '../../../../src/modules/auth/password.js';
import { getDefaultCategories } from '../../../../src/modules/categories/category.defaults.js';
import { resetDb } from '../../helpers/db.js';

const app = createApp();

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

const email = 'anna@test.com';
const password = 'password123';

// past registerLimiter (10 per hour): register goes through HTTP only in its own tests
async function createUser(data: { isBlocked?: boolean } = {}) {
  return prisma.user.create({
    data: { email, passwordHash: await hashPassword(password), ...data },
  });
}

// "refresh_token=abc; Path=/api/auth; HttpOnly; ..." from the response
function refreshCookie(res: request.Response): string | undefined {
  const cookies: string[] = res.get('Set-Cookie') ?? [];
  return cookies.find((c) => c.startsWith('refresh_token='));
}

// the part a browser sends back: "refresh_token=abc"
const sendable = (cookie: string | undefined) => cookie?.split(';')[0] ?? '';

async function login() {
  const res = await request(app).post('/api/auth/login').send({ email, password }).expect(200);
  return { accessToken: res.body.data.accessToken as string, cookie: sendable(refreshCookie(res)) };
}

const me = (accessToken: string) =>
  request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);

const refresh = (cookie: string) => request(app).post('/api/auth/refresh').set('Cookie', cookie);

describe('register', () => {
  it('creates the user, a refresh cookie and the default categories', async () => {
    const res = await request(app).post('/api/auth/register').send({ email, password }).expect(201);

    expect(res.body.data.user.email).toBe(email);
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(res.body.data.accessToken).toEqual(expect.any(String));

    const cookie = refreshCookie(res);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Path=/api/auth');

    const categories = await prisma.category.count({ where: { userId: res.body.data.user.id } });
    expect(categories).toBe(getDefaultCategories('en').length);
  });

  // the email is lowercased, so a different case is the same email
  it('rejects a taken email', async () => {
    await request(app).post('/api/auth/register').send({ email, password }).expect(201);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'Anna@Test.com', password })
      .expect(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });
});

describe('login', () => {
  it('logs in with the right password', async () => {
    await createUser();
    const res = await request(app).post('/api/auth/login').send({ email, password }).expect(200);
    expect(res.body.data.accessToken).toEqual(expect.any(String));
    expect(refreshCookie(res)).toBeDefined();
  });

  // otherwise the response would tell which emails are registered
  it('answers a wrong password and an unknown email the same way', async () => {
    await createUser();
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'wrong-password' })
      .expect(401);
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@test.com', password })
      .expect(401);

    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it('tells a blocked user about the block only after the right password', async () => {
    await createUser({ isBlocked: true });
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'wrong-password' })
      .expect(401);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');

    const rightPassword = await request(app)
      .post('/api/auth/login')
      .send({ email, password })
      .expect(403);
    expect(rightPassword.body.error.code).toBe('USER_BLOCKED');
  });
});

describe('refresh', () => {
  it('gives a new access token and a new refresh cookie', async () => {
    await createUser();
    const { cookie } = await login();

    const res = await refresh(cookie).expect(200);
    expect(res.body.data.accessToken).toEqual(expect.any(String));
    expect(sendable(refreshCookie(res))).not.toBe(cookie);
  });

  // a parallel request of the same client (two tabs), not a theft
  it('answers an old token within 10 s with an access token only', async () => {
    await createUser();
    const { cookie: oldCookie } = await login();
    const first = await refresh(oldCookie).expect(200);

    const second = await refresh(oldCookie).expect(200);
    expect(second.body.data.accessToken).toEqual(expect.any(String));
    expect(refreshCookie(second)).toBeUndefined();

    await refresh(sendable(refreshCookie(first))).expect(200);
  });

  it('revokes the session when an old token comes after 10 s', async () => {
    await createUser();
    const { accessToken, cookie: oldCookie } = await login();
    const first = await refresh(oldCookie).expect(200);
    await prisma.usedRefreshToken.updateMany({ data: { usedAt: new Date(Date.now() - 11_000) } });

    await refresh(oldCookie).expect(401);

    await refresh(sendable(refreshCookie(first))).expect(401);
    await me(accessToken).expect(401);
  });
});

describe('logout', () => {
  it('stops the access token and the refresh cookie from working', async () => {
    await createUser();
    const { accessToken, cookie } = await login();
    await me(accessToken).expect(200);

    const res = await request(app).post('/api/auth/logout').set('Cookie', cookie).expect(204);
    expect(refreshCookie(res)).toMatch(/^refresh_token=;/);

    // the JWT itself is still valid for 15 min: only the session check in requireAuth stops it
    await me(accessToken).expect(401);
    await refresh(cookie).expect(401);
  });
});
