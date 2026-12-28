import 'server-only';
import { createHash } from 'node:crypto';

/**
 * Who may open /admin: the SHA-256 of their address, in ADMIN_EMAIL_SHA256
 * (comma-separated). This repository is public and the address is a person's:
 * the hash keeps it out of the code and of search engines. It is not what
 * protects the page: that is Google's signature on the session
 * (lib/follow/id-token.ts), so knowing the address opens nothing.
 */
export const emailHash = (email: string): string => createHash('sha256').update(email.trim().toLowerCase()).digest('hex');

export function adminsFromEnv(env: Record<string, string | undefined>): ReadonlySet<string> {
  return new Set((env.ADMIN_EMAIL_SHA256 ?? '').split(',').flatMap((hash) => (/^[0-9a-f]{64}$/.test(hash.trim()) ? [hash.trim()] : [])));
}

/** `email`: only one the account proved (`Caller.email`), or null. */
export const isAdmin = (email: string | null, admins: ReadonlySet<string>): boolean => email !== null && admins.has(emailHash(email));
