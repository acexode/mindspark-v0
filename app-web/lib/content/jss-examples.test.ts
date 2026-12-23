import { describe, expect, it, vi } from "vitest";
import { probePool, remedyExample } from "@/lib/server/misconceptions/catalogue";
import { visibleSubtopicIds } from "./class-visibility";
import { subtopicOfExample } from "./examples-schema";
import { getContentIndex, getSubject, getWorkedExamples } from "./loader";
import { fitToClass, isTaught } from "./misconception-class";

vi.mock("server-only", () => ({}));

const MATHS = "sec.mathematics";
const JSS = ["JSS1", "JSS2", "JSS3"];
const subject = getSubject(MATHS)!;
const junior = subject.topics.flatMap((t) => t.subtopics.filter((s) => (s.classLevels ?? t.classLevels ?? []).some((c) => JSS.includes(c))).map((s) => s.id));

/** No junior example is about these yet, so the fix-it page leaves its walkthrough out. */
const WITHOUT_EXAMPLE = ["sec.mathematics.mc.cancelling-terms-not-factors"];

describe("worked examples for junior classes", () => {
  it("gives every JSS Mathematics lesson two examples", () => {
    expect(junior.length).toBeGreaterThanOrEqual(38);
    for (const id of junior) expect(getWorkedExamples(id).length, id).toBe(2);
  });

  it.each(JSS)("a %s fix-it page walks through an example from work that class has met", (classLevel) => {
    const visible = visibleSubtopicIds(subject, classLevel);
    const entries = [...getContentIndex().misconceptionById.values()].filter((m) => m.id.startsWith(`${MATHS}.`) && m.subtopicIds.some((id) => visible.has(id)));
    const without: string[] = [];
    for (const entry of entries) {
      const fitted = fitToClass(entry, classLevel, (subtopicIds) => probePool({ ...entry, subtopicIds }).length);
      const example = remedyExample(fitted);
      if (!example) {
        without.push(entry.id);
        continue;
      }
      const from = subtopicOfExample(example.id);
      expect(isTaught(from, classLevel), `${entry.id}: ${example.id}`).toBe(true);
      expect(visible.has(from), `${entry.id}: ${example.id}`).toBe(true);
    }
    expect(entries.length).toBeGreaterThan(0);
    expect(without.filter((id) => !WITHOUT_EXAMPLE.includes(id))).toEqual([]);
  });
});
