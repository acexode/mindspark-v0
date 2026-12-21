import { describe, expect, it } from "vitest";
import type { MisconceptionMap } from "@/lib/domain/misconceptions/types";
import { patternsSummary, patternsWords } from "./patterns";

const state = (status: MisconceptionMap[string]["status"], since: string) => ({ status, hits: [], since, reason: "r" });
const names: Record<string, string> = { "sec.m.mc.a": "Losing a minus sign", "sec.m.mc.b": "Squaring a sum term by term", "sec.m.mc.c": "Truncating" };

describe("report: patterns", () => {
  it("is left off when nothing is confirmed or put right; a suspicion is never shown", () => {
    expect(patternsSummary({ "sec.m.mc.a": state("suspected", "2027-01-01") }, (id) => names[id] ?? null)).toBeNull();
  });

  it("names confirmed patterns, newest first, and counts the ones put right", () => {
    const map: MisconceptionMap = {
      "sec.m.mc.a": state("confirmed", "2027-01-01"),
      "sec.m.mc.b": state("confirmed", "2027-01-03"),
      "sec.m.mc.c": state("resolved", "2027-01-02"),
    };
    const report = patternsSummary(map, (id) => names[id] ?? null)!;
    expect(report).toEqual({ working: ["Squaring a sum term by term", "Losing a minus sign"], workingCount: 2, resolved: 1 });
    expect(patternsWords(report, "student", "Ada")).toEqual({ title: "Patterns we're working on", line: "You are fixing 2 patterns, and have put 1 right for good." });
    expect(patternsWords(report, "parent", "Ada")).toEqual({ title: "Common mistakes being corrected", line: "Ada is correcting 2 common mistakes, and has put 1 right for good." });
    expect(patternsWords({ working: [], workingCount: 0, resolved: 2 }, "parent", "")).toEqual({ title: "Common mistakes being corrected", line: "The student has put 2 right for good." });
  });
});
