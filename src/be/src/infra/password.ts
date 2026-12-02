import { hash, verify } from '@node-rs/argon2';

/**
 * REQ-ACC-02 / REQ-NFR-13: Argon2id with the library defaults
 * (m = 19 MiB, t = 2, p = 1 — the OWASP Password Storage Cheat Sheet baseline).
 * The hash string carries its own parameters, so raising them later stays compatible.
 */
export function hashSecret(plain: string): Promise<string> {
  return hash(plain);
}

export async function verifySecret(hashed: string, plain: string): Promise<boolean> {
  try {
    return await verify(hashed, plain);
  } catch {
    return false;
  }
}

let dummy: Promise<string> | undefined;

/** Spend the same time as a real check when the account does not exist (no user enumeration). */
export async function verifyAgainstDummy(plain: string): Promise<false> {
  dummy ??= hash('t-coffee-dummy-password');
  await verifySecret(await dummy, plain);
  return false;
}
