import { describe, expect, it } from "vitest";
import { afterFailure, isLocked, LOCKOUT_POLICY, type LockoutState } from "./lockout";

const MIN = 60_000;

describe("sign-in lockout", () => {
  it("locks on the fifth wrong password inside ten minutes, for ten minutes", () => {
    let state: LockoutState | null = null;
    for (let i = 0; i < LOCKOUT_POLICY.maxFailures - 1; i++) state = afterFailure(state, i * MIN);
    expect(isLocked(state, 4 * MIN)).toBe(false);
    state = afterFailure(state, 4 * MIN);
    expect(isLocked(state, 4 * MIN)).toBe(true);
    expect(isLocked(state, 13 * MIN)).toBe(true);
    expect(isLocked(state, 14 * MIN + 1)).toBe(false);
  });

  it("forgets failures spread wider than the window", () => {
    let state: LockoutState | null = null;
    for (let i = 0; i < 10; i++) state = afterFailure(state, i * 3 * MIN);
    expect(isLocked(state, 30 * MIN)).toBe(false);
  });

  it("starts counting again after a lock runs out", () => {
    let state: LockoutState | null = null;
    for (let i = 0; i < 5; i++) state = afterFailure(state, 0);
    state = afterFailure(state, 11 * MIN);
    expect(state).toMatchObject({ failures: 1, lockedUntil: null });
  });
});
