import { describe, expect, it } from "vitest";
import { consentErrors, consentRecord, needsConsent, safeNextPath } from "./consent";

const NOW = new Date("2026-12-21T09:00:00.000Z");

describe("consent", () => {
  it("asks secondary students for both boxes and university students for the notice only", () => {
    expect(consentErrors({ level: "secondary", agreedToNotice: true, guardianAware: false })).toHaveProperty("guardian");
    expect(consentErrors({ level: "secondary", agreedToNotice: false, guardianAware: true })).toHaveProperty("notice");
    expect(consentErrors({ level: "secondary", agreedToNotice: true, guardianAware: true })).toEqual({});
    expect(consentErrors({ level: "undergraduate", agreedToNotice: true, guardianAware: false })).toEqual({});
  });

  it("records the version and time, and never a guardian flag for a university student", () => {
    expect(consentRecord({ level: "undergraduate", agreedToNotice: true, guardianAware: true }, "2026-12-21", "signup", NOW)).toEqual({
      at: "2026-12-21T09:00:00.000Z",
      noticeVersion: "2026-12-21",
      guardianAware: false,
      via: "signup",
    });
  });

  it("asks again when there is no record, when the notice is newer, or when a secondary record lacks the guardian box", () => {
    const record = consentRecord({ level: "secondary", agreedToNotice: true, guardianAware: true }, "2026-12-21", "signup", NOW);
    expect(needsConsent(undefined, "secondary", "2026-12-21")).toBe(true);
    expect(needsConsent(record, "secondary", "2026-12-21")).toBe(false);
    expect(needsConsent(record, "secondary", "2027-03-01")).toBe(true);
    expect(needsConsent({ ...record, guardianAware: false }, "secondary", "2026-12-21")).toBe(true);
    expect(needsConsent({ ...record, guardianAware: false }, "undergraduate", "2026-12-21")).toBe(false);
  });

  it("sends a student on only to our own starting points", () => {
    expect(safeNextPath("/onboarding")).toBe("/onboarding");
    expect(safeNextPath("https://evil.example")).toBe("/home");
    expect(safeNextPath("//evil.example")).toBe("/home");
    expect(safeNextPath(undefined)).toBe("/home");
  });
});
