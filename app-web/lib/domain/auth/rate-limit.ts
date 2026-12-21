/**
 * Sign-in attempts per client address and name, on top of Better Auth's per-address ceiling and the per-name lockout.
 *
 * A whole class signs in from one school address, so the per-address ceiling has to be loose (better-auth.ts,
 * RATE_LIMITS). This narrower limit keys on address + username or email, so one browser hammering one account is
 * slowed without touching the rest of the class. It counts every attempt, right or wrong; wrong passwords also count
 * towards the lockout (lockout.ts), which follows a name across addresses.
 */
export interface RateRule {
  windowMs: number;
  max: number;
}

export interface RateState {
  count: number;
  windowStart: number;
}

export const SIGN_IN_PER_NAME: RateRule = { windowMs: 60_000, max: 10 };

/** One more attempt in a fixed window: allowed while the count stays within `max`. */
export function consumeAttempt(state: RateState | null, rule: RateRule, now: number): { next: RateState; allowed: boolean } {
  const fresh = !state || now - state.windowStart >= rule.windowMs;
  const next = fresh ? { count: 1, windowStart: now } : { count: state.count + 1, windowStart: state.windowStart };
  return { next, allowed: next.count <= rule.max };
}

export function isExpired(state: RateState, rule: RateRule, now: number): boolean {
  return now - state.windowStart >= rule.windowMs;
}

export function signInAttemptKey(ip: string, nameKey: string): string {
  return `mindspark:sign-in:${ip}|${nameKey}`;
}
