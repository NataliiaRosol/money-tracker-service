import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../../../src/config/env.js';
import { isSessionActive } from '../../../../src/modules/auth/auth.service.js';

const NOW = new Date('2026-12-22T12:00:00Z');
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const at = (ms: number) => new Date(NOW.getTime() + ms);


const active = {
  revokedAt: null,
  expiresAt: at(30 * DAY_MS),
  createdAt: at(-DAY_MS),
  user: { isBlocked: false },
};

describe('isSessionActive', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is true for a live session', () => {
    expect(isSessionActive(active)).toBe(true);
  });

  it('is false for a revoked session', () => {
    expect(isSessionActive({ ...active, revokedAt: at(-HOUR_MS) })).toBe(false);
  });

  describe('expiresAt', () => {
    it('is true a millisecond before it', () => {
      expect(isSessionActive({ ...active, expiresAt: at(1) })).toBe(true);
    });

    it('is false right at it', () => {
      expect(isSessionActive({ ...active, expiresAt: NOW })).toBe(false);
    });
  });

  it('is false for a session older than SESSION_MAX_DAYS, even if expiresAt is ahead', () => {
    const createdAt = at(-(env.SESSION_MAX_DAYS + 1) * DAY_MS);
    expect(isSessionActive({ ...active, createdAt })).toBe(false);
  });

  it('is false when the user is blocked', () => {
    expect(isSessionActive({ ...active, user: { isBlocked: true } })).toBe(false);
  });
});
