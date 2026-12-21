/**
 * Sign-in lockout per username or email: after 5 wrong passwords within 10 minutes, that name is locked for 10
 * minutes. It counts names nobody has too, so a lock never tells anyone whether an account exists. Per-IP limits are
 * separate (Better Auth's rate limiter); this one stops slow guessing at one account from many addresses.
 */
export const LOCKOUT_POLICY = { maxFailures: 5, windowMs: 10 * 60_000, lockMs: 10 * 60_000 } as const;

export interface LockoutState {
  failures: number;
  firstFailureAt: number;
  lockedUntil: number | null;
}

export function isLocked(state: LockoutState | null, now: number): boolean {
  return Boolean(state?.lockedUntil && state.lockedUntil > now);
}

/** The state after one more wrong password. A window that has run out starts again from this failure. */
export function afterFailure(state: LockoutState | null, now: number, policy = LOCKOUT_POLICY): LockoutState {
  const fresh = !state || now - state.firstFailureAt > policy.windowMs || (state.lockedUntil !== null && state.lockedUntil <= now);
  const failures = fresh ? 1 : state.failures + 1;
  const firstFailureAt = fresh ? now : state.firstFailureAt;
  return { failures, firstFailureAt, lockedUntil: failures >= policy.maxFailures ? now + policy.lockMs : null };
}

/**
 * True when an entry no longer affects anything: its lock is over, or (never locked) its window has run out. The next
 * failure would start afresh either way (see afterFailure), so it can be deleted.
 */
export function isSpent(state: LockoutState, now: number, policy = LOCKOUT_POLICY): boolean {
  if (state.lockedUntil !== null) return state.lockedUntil <= now;
  return now - state.firstFailureAt > policy.windowMs;
}

export function lockoutKey(kind: "username" | "email", identifier: string): string {
  return `${kind}:${identifier}`;
}
