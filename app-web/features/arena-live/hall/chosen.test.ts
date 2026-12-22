import { describe, expect, it } from "vitest";
import { readChosen } from "./chosen";

const subjects = [{ id: "sec.mathematics", name: "Mathematics", mine: true, topics: [{ id: "sec.mathematics.algebra", name: "Algebra", questions: 60 }] }];

describe("a subject and topic brought to the Arena", () => {
  it.each([
    [{ subject: "mathematics", topic: "algebra" }, "Mathematics: Algebra", "?subject=mathematics&topic=algebra"],
    [{ subject: "sec.mathematics", topic: "sec.mathematics.algebra" }, "Mathematics: Algebra", "?subject=mathematics&topic=algebra"],
    [{ subject: "mathematics" }, "Mathematics", "?subject=mathematics"],
    [{ subject: "mathematics", topic: "no-such" }, "Mathematics", "?subject=mathematics"],
  ])("%j", (query, name, address) => expect(readChosen(subjects, query)).toMatchObject({ name, query: address }));
  it.each([{}, { subject: "no-such" }, { topic: "algebra" }])("nothing from %j", (query) => expect(readChosen(subjects, query)).toBeUndefined());
});
