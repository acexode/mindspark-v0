import { describe, expect, it } from "vitest";
import { consumeAttempt, isExpired, SIGN_IN_PER_NAME, signInAttemptKey, type RateState } from "./rate-limit";

describe("sign-in attempts per address and name", () => {
  it("allows the rule's number of attempts in a window, then refuses until the window ends", () => {
    let state: RateState | null = null;
    for (let i = 0; i < SIGN_IN_PER_NAME.max; i++) {
      const step = consumeAttempt(state, SIGN_IN_PER_NAME, i * 1000);
      expect(step.allowed).toBe(true);
      state = step.next;
    }
    const refused = consumeAttempt(state, SIGN_IN_PER_NAME, 30_000);
    expect(refused.allowed).toBe(false);
    expect(isExpired(refused.next, SIGN_IN_PER_NAME, 59_999)).toBe(false);
    expect(consumeAttempt(refused.next, SIGN_IN_PER_NAME, 60_000)).toEqual({ next: { count: 1, windowStart: 60_000 }, allowed: true });
  });

  it("keys on both the address and the name", () => {
    expect(signInAttemptKey("203.0.113.9", "username:ada")).not.toBe(signInAttemptKey("203.0.113.9", "username:bola"));
    expect(signInAttemptKey("203.0.113.9", "username:ada")).not.toBe(signInAttemptKey("203.0.113.10", "username:ada"));
  });
});
