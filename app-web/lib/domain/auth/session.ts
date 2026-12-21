/**
 * Sliding sessions: a session is renewed to its full length once a student is active in its second half, so someone
 * who uses Mindspark every week is never signed out, and a forgotten browser still runs out. Renewing at half-life
 * (not on every request) keeps the writes rare.
 */
export function renewalDue(issuedAt: number | null, lifetimeMs: number, now: number): boolean {
  if (issuedAt === null || !Number.isFinite(issuedAt) || issuedAt > now) return true;
  return now - issuedAt >= lifetimeMs / 2;
}
