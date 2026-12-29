import { SignJWT } from 'jose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../../../src/config/env.js';
import {
  sessionMaxAgeExceeded,
  signAccess,
  verifyAccessToken,
} from '../../../../src/modules/auth/tokens.js';

const userId = 'user-1';
const sessionId = 'session-1';

const NOW = new Date('2026-12-22T12:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

// verifyAccessToken turns every problem into the same 401,
// so the response doesn't tell an attacker what exactly is wrong with the token
async function expectUnauthorized(token: string) {
  await expect(verifyAccessToken(token)).rejects.toMatchObject({
    statusCode: 401,
    code: 'UNAUTHORIZED',
  });
}

type SignOptions = { secret?: string; audience?: string; payload?: Record<string, unknown> };

// signs a token the way signAccess does, but lets a test break one part of it
function signWith({
  secret = env.JWT_ACCESS_SECRET,
  audience = 'money-tracker-web',
  payload = { sid: sessionId },
}: SignOptions = {}) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuer('money-tracker-api')
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime('15m')
    .sign(new TextEncoder().encode(secret));
}

describe('signAccess and verifyAccessToken', () => {
  it('returns the same ids that signAccess put in', async () => {
    const token = await signAccess(userId, sessionId);
    const result = await verifyAccessToken(token);
    expect(result).toEqual({ userId, sessionId });
  });

  it.each(['garbage', 'a.b.c', ''])('rejects "%s"', async (token) => {
    await expectUnauthorized(token);
  });

  // someone swaps the user id in the payload, but can't sign it again without the secret
  it('rejects a token whose payload was changed', async () => {
    const [header, payload = '', signature] = (await signAccess(userId, sessionId)).split('.');
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    const forged = Buffer.from(JSON.stringify({ ...claims, sub: 'someone-else' })).toString(
      'base64url',
    );
    await expectUnauthorized(`${header}.${forged}.${signature}`);
  });

  // if this one failed, the tests below would fail because of signWith, not because of what they change
  it('accepts a token from signWith as it is', async () => {
    const result = await verifyAccessToken(await signWith());
    expect(result).toEqual({ userId, sessionId });
  });

  it('rejects a token signed with another secret', async () => {
    await expectUnauthorized(await signWith({ secret: 'another-secret-another-secret-123' }));
  });

  it('rejects a token made for another audience', async () => {
    await expectUnauthorized(await signWith({ audience: 'another-app' }));
  });

  it('rejects a token without a session id', async () => {
    await expectUnauthorized(await signWith({ payload: {} }));
  });

  describe('expiry (JWT_EXPIRES_IN=15m in .env.test)', () => {
    // only Date is faked: the rest keeps real timers, so jose and crypto don't hang
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW);
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('accepts the token a second before it expires', async () => {
      const token = await signAccess(userId, sessionId);
      vi.setSystemTime(new Date('2026-12-22T12:14:59Z'));
      const result = await verifyAccessToken(token);
      expect(result).toEqual({ userId, sessionId });
    });

    it('rejects the token once it expires', async () => {
      const token = await signAccess(userId, sessionId);
      vi.setSystemTime(new Date('2026-12-22T12:15:00Z'));
      await expectUnauthorized(token);
    });
  });
});

describe('sessionMaxAgeExceeded', () => {
  // the real clock moves between two lines of a test, and right at the limit
  // even 1 ms decides the answer, so time stands still here
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // taken from env, so the test keeps working if SESSION_MAX_DAYS changes
  const maxAgeMs = env.SESSION_MAX_DAYS * DAY_MS;

  it('is false for a session created just now', () => {
    expect(sessionMaxAgeExceeded(NOW)).toBe(false);
  });

  it('is false for a session exactly SESSION_MAX_DAYS old', () => {
    expect(sessionMaxAgeExceeded(new Date(NOW.getTime() - maxAgeMs))).toBe(false);
  });

  it('is true 1 ms after SESSION_MAX_DAYS', () => {
    expect(sessionMaxAgeExceeded(new Date(NOW.getTime() - maxAgeMs - 1))).toBe(true);
  });
});
