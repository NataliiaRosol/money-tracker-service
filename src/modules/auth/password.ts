import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';

export const hashPassword = (p: string) => argon2.hash(p);
export const verifyPassword = (hash: string, p: string) => argon2.verify(hash, p);

// hash of a random password nobody knows, computed once at startup. It goes through the same
// hashPassword, so its parameters (m, t, p) match real hashes and verify against it takes as long
const dummyHash = await hashPassword(randomBytes(32).toString('hex'));

// for login: argon2 runs every time, also when there is no user or the user has no password
// (signed up via Google), so the response time doesn't reveal whether the email is registered.
// Without a real hash the result is always false, whatever verify returned
export async function verifyPasswordOrDummy(hash: string | null, password: string) {
  const ok = await argon2.verify(hash ?? dummyHash, password);
  return hash !== null && ok;
}
