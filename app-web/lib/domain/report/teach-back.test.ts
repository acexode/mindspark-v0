import { describe, expect, it } from "vitest";
import { teachBackSummary, teachBackWords } from "./teach-back";

const names: Record<string, string> = { a: "Linear equations", b: "Quadratic equations", c: "Circle theorems", d: "Logarithms" };
const nameOf = (id: string) => names[id] ?? null;

describe("teachBackSummary", () => {
  it("is null with no lessons explained", () => {
    expect(teachBackSummary(undefined, nameOf)).toBeNull();
    expect(teachBackSummary({ gone: { best: 90, lastOn: "2026-12-01" } }, nameOf)).toBeNull();
  });

  it("counts lessons and badges and shows badges first, then the best coverage", () => {
    const report = teachBackSummary(
      {
        a: { best: 50, lastOn: "2026-12-12" },
        b: { best: 100, badgeOn: "2026-12-05", lastOn: "2026-12-05" },
        c: { best: 83, badgeOn: "2026-11-28", lastOn: "2026-11-28" },
        d: { best: 67, lastOn: "2026-12-14" },
      },
      nameOf,
    );
    expect(report).toEqual({
      explained: 4,
      badges: 2,
      lessons: [
        { name: "Quadratic equations", best: 100, badge: true },
        { name: "Circle theorems", best: 83, badge: true },
        { name: "Logarithms", best: 67, badge: false },
      ],
    });
  });
});

describe("teachBackWords", () => {
  const report = { explained: 3, badges: 1, lessons: [] };
  it("speaks to the student", () => {
    expect(teachBackWords(report, "student", "Tunde")).toEqual({ title: "Lessons you explained", line: "You explained 3 lessons in your own words and earned 1 Teaching Mastery badge." });
  });
  it("names the student for a parent, and leaves out badges when there are none", () => {
    expect(teachBackWords({ ...report, explained: 1, badges: 0 }, "parent", "Tunde").line).toBe("Tunde explained 1 lesson in their own words in Teach Me Back.");
    expect(teachBackWords(report, "parent", " ").line.startsWith("The student explained")).toBe(true);
  });
});
