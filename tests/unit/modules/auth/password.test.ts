import argon2 from 'argon2';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hashPassword, verifyPasswordOrDummy } from '../../../../src/modules/auth/password.js';

// argon2 is slow on purpose, so the hash is made once for the whole file
const hash = await hashPassword('correct-password');

describe('verifyPasswordOrDummy', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is true for the right password', async () => {
    expect(await verifyPasswordOrDummy(hash, 'correct-password')).toBe(true);
  });

  it('is false for a wrong password', async () => {
    expect(await verifyPasswordOrDummy(hash, 'wrong-password')).toBe(false);
  });

  it.each(['correct-password', 'anything', ''])(
    'is false for a null hash, whatever the password: "%s"',
    async (password) => {
      expect(await verifyPasswordOrDummy(null, password)).toBe(false);
    },
  );

  it('is false for a null hash even if argon2 says the password matches', async () => {
    vi.spyOn(argon2, 'verify').mockResolvedValue(true);

    expect(await verifyPasswordOrDummy(hash, 'wrong-password')).toBe(true);

    expect(await verifyPasswordOrDummy(null, 'anything')).toBe(false);
  });

  it('still runs argon2 for a null hash', async () => {
    const verify = vi.spyOn(argon2, 'verify');

    await verifyPasswordOrDummy(null, 'anything');

    expect(verify).toHaveBeenCalledOnce();
    expect(verify).toHaveBeenCalledWith(expect.any(String), 'anything');
  });
});
