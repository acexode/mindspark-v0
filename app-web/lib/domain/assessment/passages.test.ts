import { describe, expect, it } from "vitest";
import { groupByPassage, stayOnPassage } from "./passages";

const q = (id: string, passageId?: string) => ({ id, passageId });
const pool = [q("a", "p1"), q("b"), q("c", "p2"), q("d", "p1"), q("e", "p2")];
const ids = (list: Array<{ id: string }>) => list.map((x) => x.id);

describe("passages in practice and quizzes", () => {
  it("stays on a passage until its questions are used up, then opens the pool again", () => {
    expect(ids(stayOnPassage(pool, []))).toEqual(["a", "b", "c", "d", "e"]);
    expect(ids(stayOnPassage(pool, ["a"]))).toEqual(["d"]);
    expect(ids(stayOnPassage(pool, ["a", "d"]))).toHaveLength(5);
    expect(ids(stayOnPassage(pool, ["b"]))).toHaveLength(5);
  });

  it("brings a passage's questions together without losing or repeating any", () => {
    expect(ids(groupByPassage(pool))).toEqual(["a", "d", "b", "c", "e"]);
  });
});
