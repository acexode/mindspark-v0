import { describe, expect, it } from "vitest";
import { daysBefore, lagosDay, lastDays } from "./day";
import { asFeature, decideBudget, globalAlertLevel, readLimits, type UsageNow } from "./limits";
import { costMicros, estimateTokens, formatUsd, priceFor, UNKNOWN_PRICE } from "./prices";
import { limitLine, limitMessage } from "./wording";

describe("prices", () => {
  it("prices gpt-4o-mini at $0.15 in and $0.60 out per million tokens", () => {
    expect(costMicros("gpt-4o-mini", 1_000_000, 0)).toBe(150_000);
    expect(costMicros("gpt-4o-mini", 3000, 300)).toBe(450 + 180);
  });

  it("uses the base model's price for a dated or prefixed id, and a high price for an unknown one", () => {
    expect(priceFor("gpt-4o-mini-2024-07-18")).toEqual(priceFor("gpt-4o-mini"));
    expect(priceFor("openai/gpt-4o-mini")).toEqual(priceFor("gpt-4o-mini"));
    expect(priceFor("gpt-4o-2024-08-06").inputPerMillion).toBe(2.5);
    expect(priceFor("some-new-model")).toBe(UNKNOWN_PRICE);
  });

  it("treats missing usage as zero and estimates tokens from characters", () => {
    expect(costMicros("gpt-4o-mini", Number.NaN, -3)).toBe(0);
    expect(estimateTokens(10)).toBe(3);
    expect(formatUsd(12_345)).toBe("$0.0123");
    expect(formatUsd(12_400_000)).toBe("$12.40");
  });
});

describe("Lagos days", () => {
  it("rolls over at midnight West Africa Time, which is 23:00 UTC", () => {
    expect(lagosDay(new Date("2026-12-21T22:59:00Z"))).toBe("2026-12-21");
    expect(lagosDay(new Date("2026-12-21T23:00:00Z"))).toBe("2026-12-22");
  });

  it("counts back across a month end", () => {
    expect(daysBefore("2027-01-02", 3)).toBe("2026-12-30");
    expect(lastDays("2027-01-02", 3)).toEqual(["2026-12-31", "2027-01-01", "2027-01-02"]);
  });
});

describe("limits", () => {
  const limits = readLimits({});
  const usage = (byFeature: UsageNow["byFeature"], globalToday = 0): UsageNow => ({ byFeature, globalToday });

  it("has defaults per level and bucket, and reads overrides from the environment", () => {
    expect(limits.student.secondary.chat).toBe(120_000);
    expect(limits.student.undergraduate.study).toBe(60_000);
    expect(limits.globalDaily).toBe(100_000_000);
    const custom = readLimits({ AI_LIMIT_SECONDARY_CHAT_USD: "0.05", AI_GLOBAL_DAILY_USD: "0", AI_LIMIT_UNIVERSITY_CHAT_USD: "lots" });
    expect(custom.student.secondary.chat).toBe(50_000);
    expect(custom.globalDaily).toBe(0);
    expect(custom.student.undergraduate.chat).toBe(150_000);
  });

  it("adds the features of one bucket together and keeps buckets apart", () => {
    expect(decideBudget("tutor", "secondary", usage({ tutor: 100_000, "tutor-scope": 20_000 }), limits)).toEqual({ allowed: false, kind: "student", bucket: "chat" });
    // Tutor time used up: theory marking is a separate allowance.
    expect(decideBudget("theory-marking", "secondary", usage({ tutor: 30_000 }), limits)).toEqual({ allowed: true });
    expect(decideBudget("topic-guide", "undergraduate", usage({ tutor: 30_000, "study-lab": 59_000 }), limits)).toEqual({ allowed: true });
  });

  it("stops everyone at the global ceiling, and a ceiling of 0 means none", () => {
    expect(decideBudget("tutor", "secondary", usage({}, 100_000_000), limits)).toMatchObject({ allowed: false, kind: "global" });
    expect(decideBudget("tutor", "secondary", usage({}, 999_000_000), readLimits({ AI_GLOBAL_DAILY_USD: "0" }))).toEqual({ allowed: true });
  });

  it("warns the operator from 80% of the ceiling", () => {
    expect(globalAlertLevel(79_999_999, limits)).toBe("none");
    expect(globalAlertLevel(80_000_000, limits)).toBe("alert");
    expect(globalAlertLevel(100_000_000, limits)).toBe("cap");
  });

  it("counts an unknown task name as tutor time", () => {
    expect(asFeature("coach-summary")).toBe("coach-summary");
    expect(asFeature("something-new")).toBe("tutor");
  });
});

describe("limit wording", () => {
  it("says when it comes back and what still works, without blaming anyone", () => {
    const tutor = limitMessage("student", "tutor");
    expect(tutor.title).toBe("You've used today's tutor time");
    expect(tutor.body).toMatch(/comes back tomorrow/);
    expect(limitMessage("global", "study-lab").body).toMatch(/Mindspark has used/);
    for (const surface of ["tutor", "teach-back", "study-lab", "theory", "coach", "notes", "drafting"] as const) {
      expect(limitLine("student", surface)).not.toMatch(/!/);
    }
  });
});
