import { beforeAll, describe, expect, it, vi } from "vitest";
import { mastery } from "@/lib/domain/knowledge-graph/fixtures.test-helpers";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";

vi.mock("server-only", () => ({}));
const { plannerSubjects } = await import("./service");
const { getContentIndex } = await import("@/lib/content/loader");
const { homeRootCause, whyStuck } = await import("@/lib/server/knowledge-graph/service");

const DSA = "ug.cs-data-structures-algorithms";
const MERGE_SORT = `${DSA}.sorting.merge-sort`;
const ANALYSING = `${DSA}.complexity.analysing-algorithms`;
const RECURSION = "ug.cs-programming-fundamentals.functions.recursion";

/** A second-semester Computer Science student who no longer takes the first-semester course. */
const student: StudentProfile = {
  ...DEFAULT_STUDENT_PROFILE,
  educationLevel: "undergraduate",
  classLevel: "Year1",
  programmeId: "bsc-computer-science",
  selectedSubjectIds: [DSA],
  mastery: mastery({ [MERGE_SORT]: [20, 4], [RECURSION]: [15, 6], [ANALYSING]: [40, 6] }),
};

// Reading every course from disk can take longer than one test may.
beforeAll(() => void getContentIndex(), 60_000);

describe("root causes for a university student", () => {
  it("go back to an earlier course first when that is where the gap is", () => {
    const [first, second] = whyStuck(student, MERGE_SORT);
    expect(first.subtopicId).toBe(RECURSION);
    expect(first.courseOrder).toBe(false);
    expect(first.reason).toContain("(Programming Fundamentals)");
    expect(second.subtopicId).toBe(ANALYSING);
    expect(homeRootCause(student)?.subtopicId).toBe(RECURSION);
  });

  it("the planner uses the strongest cause inside the course it is planning", () => {
    const [course] = plannerSubjects(student);
    expect(course.rootCauses?.[MERGE_SORT]?.subtopicId).toBe(ANALYSING);
  });
});
