import { describe, expect, it, vi } from "vitest";
import { DEFAULT_STUDENT_PROFILE, type StudentProfile } from "@/lib/domain/student/types";
import type { MasteryMap } from "@/lib/domain/mastery/mastery";

vi.mock("server-only", () => ({}));
const { stuckOffers } = await import("./service");

const QUADRATICS = "sec.mathematics.algebra.quadratic-equations";
const FACTORISATION = "sec.mathematics.algebra.factorisation";
const LINEAR = "sec.mathematics.algebra.linear-equations";
const EXPRESSIONS = "sec.mathematics.algebra.expressions";

function record(id: string, score: number, evidenceCount: number) {
  return { subtopicId: id, score, evidenceCount, state: "exploring" as const, lastPractisedAt: "2026-12-20T10:00:00.000Z" };
}

/** Everything up to three steps behind quadratics, strong, so only the subtopics a test sets decide. */
const BACKGROUND: MasteryMap = Object.fromEntries(
  [
    "sec.mathematics.jss-number.directed-numbers",
    "sec.mathematics.jss-number.lcm-and-hcf",
    "sec.mathematics.jss-number.whole-numbers-and-primes",
    "sec.mathematics.number-and-numeration.fractions-and-decimals",
  ].map((id) => [id, record(id, 90, 6)]),
);

function profile(own: MasteryMap): StudentProfile {
  const mastery = { ...BACKGROUND, ...own };
  return {
    ...DEFAULT_STUDENT_PROFILE,
    educationLevel: "secondary",
    classLevel: "SS3",
    selectedSubjectIds: ["sec.mathematics"],
    mastery,
    visitedSubtopicIds: Object.fromEntries(Object.keys(mastery).map((id) => [id, "2026-12-20"])),
  };
}

describe("stuckOffers", () => {
  it("offers Why am I stuck? for a low subtopic with a weaker one behind it, naming the cause", () => {
    const p = profile({
      [QUADRATICS]: record(QUADRATICS, 25, 6),
      [FACTORISATION]: record(FACTORISATION, 30, 5),
      [LINEAR]: record(LINEAR, 80, 6),
      [EXPRESSIONS]: record(EXPRESSIONS, 85, 6),
    });
    const [offer, ...rest] = stuckOffers(p, [QUADRATICS, QUADRATICS]);
    expect(rest).toEqual([]);
    expect(offer).toMatchObject({ subtopicId: QUADRATICS, score: 25, causeName: "Expansion and Factorisation", causeKind: "weak", causeScore: 30 });
    expect(offer!.href).toBe("/learn/mathematics/algebra/quadratic-equations/stuck");
  });

  it("leaves out a subtopic that is not low, has too few answers, or has nothing weaker behind it", () => {
    const strongParents = {
      [FACTORISATION]: record(FACTORISATION, 90, 6),
      [LINEAR]: record(LINEAR, 90, 6),
      [EXPRESSIONS]: record(EXPRESSIONS, 90, 6),
    };
    expect(stuckOffers(profile({ ...strongParents, [QUADRATICS]: record(QUADRATICS, 25, 6) }), [QUADRATICS])).toEqual([]);
    expect(stuckOffers(profile({ [QUADRATICS]: record(QUADRATICS, 60, 6), [FACTORISATION]: record(FACTORISATION, 20, 6) }), [QUADRATICS])).toEqual([]);
    expect(stuckOffers(profile({ [QUADRATICS]: record(QUADRATICS, 20, 1), [FACTORISATION]: record(FACTORISATION, 20, 6) }), [QUADRATICS])).toEqual([]);
  });

  it("ignores ids that are not in the graph and keeps at most two, weakest first", () => {
    const p = profile({
      [QUADRATICS]: record(QUADRATICS, 30, 6),
      [FACTORISATION]: record(FACTORISATION, 20, 6),
      [LINEAR]: record(LINEAR, 35, 6),
      [EXPRESSIONS]: record(EXPRESSIONS, 10, 6),
    });
    const offers = stuckOffers(p, ["sec.mathematics.algebra.not-a-subtopic", QUADRATICS, FACTORISATION, LINEAR]);
    expect(offers.map((o) => o.subtopicId)).toEqual([FACTORISATION, QUADRATICS]);
  });

  it("says when the cause is a lesson the placement check skipped", () => {
    const own = { [QUADRATICS]: record(QUADRATICS, 20, 4), [LINEAR]: record(LINEAR, 90, 6), [EXPRESSIONS]: record(EXPRESSIONS, 90, 6) };
    const p = profile(own);
    p.placement = { "sec.mathematics": { result: { at: "2026-12-20T10:00:00.000Z", classLevel: "JSS3", answers: [], pastSubtopicIds: [FACTORISATION], openTopicIds: [] } } };
    expect(stuckOffers(p, [QUADRATICS])[0]).toMatchObject({ causeName: "Expansion and Factorisation", causeKind: "untested", causePlacedPast: true, causeScore: null });
  });
});
