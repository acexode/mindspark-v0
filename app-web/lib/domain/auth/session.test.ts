import { describe, expect, it } from "vitest";
import { renewalDue } from "./session";

const DAY = 24 * 60 * 60_000;

describe("sliding session renewal", () => {
  it("renews only in the second half of the session's life", () => {
    expect(renewalDue(0, 30 * DAY, 14 * DAY)).toBe(false);
    expect(renewalDue(0, 30 * DAY, 15 * DAY)).toBe(true);
    expect(renewalDue(0, 30 * DAY, 29 * DAY)).toBe(true);
  });

  it("renews when the issue time is unknown or nonsense", () => {
    expect(renewalDue(null, 30 * DAY, 0)).toBe(true);
    expect(renewalDue(Number.NaN, 30 * DAY, 0)).toBe(true);
    expect(renewalDue(5 * DAY, 30 * DAY, 0)).toBe(true); // from the future
  });
});
