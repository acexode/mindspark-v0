import { describe, expect, it } from "vitest";
import { offlinePack, packQuestion, savedTopic } from "@/tests/helpers/offline-pack";
import { bySubject } from "@/features/offline/by-subject";
import { checksOf, placeOfLesson, practicePool, withoutKey } from "./study";

const pack = offlinePack();

describe("a saved topic", () => {
  it("steps over a lesson with nothing written", () => {
    expect(placeOfLesson(pack, "adding")).toMatchObject({ number: 1, total: 3, before: null, after: { slug: "taking" } });
    expect(placeOfLesson(pack, "taking")).toMatchObject({ before: { slug: "adding" }, after: null });
    expect(placeOfLesson(pack, "nowhere")).toBeNull();
  });

  it("finds a lesson's checks, and leaves out one that can't be marked here", () => {
    expect(checksOf(pack, pack.lessons[0]!).map((q) => q.id)).toEqual(["sec.maths.sums.adding.q001"]);
    expect(checksOf({ ...pack, questions: [] }, pack.lessons[0]!)).toEqual([]);
  });

  it("practises what has not been answered first", () => {
    const pool = practicePool(pack, null, ["sec.maths.sums.adding.q001"]);
    expect(pool.questions.map((q) => q.id)).not.toContain("sec.maths.sums.adding.q001");
    expect(practicePool(pack, null, pack.questions.map((q) => q.id)).questions).toHaveLength(3);
  });

  it("keeps to one lesson, and has nothing for one that isn't there", () => {
    expect(practicePool(pack, "taking", []).questions.map((q) => q.subtopicId)).toEqual(["sec.maths.sums.taking"]);
    expect(practicePool(pack, "nowhere", []).questions).toEqual([]);
  });

  it("gives the card a question without its key", () => {
    const shown = withoutKey(packQuestion("adding", 1, { correctValue: 3, tolerance: 0.1, distractorRationale: { b: "No" } }));
    for (const key of ["correctOptionId", "explanation", "correctValue", "tolerance", "distractorRationale"]) expect(shown).not.toHaveProperty(key);
  });
});

it("lists what is saved a subject at a time, in teaching order", () => {
  const at = (id: string, subject: string, order: number) => savedTopic(pack, { id, subject: { ...pack.subject, id: subject, name: subject }, topic: { ...pack.topic, order } });
  const groups = bySubject([at("m2", "Maths", 2), at("b1", "Biology", 1), at("m1", "Maths", 1)]);
  expect(groups.map((g) => [g.subject.name, g.topics.map((t) => t.id), g.bytes])).toEqual([
    ["Biology", ["b1"], 20_000],
    ["Maths", ["m1", "m2"], 40_000],
  ]);
});
