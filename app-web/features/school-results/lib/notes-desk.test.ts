import { expect, it } from "vitest";
import { commentProblem, noteId, toSend, usedComments, withNote, type NoteValue } from "./notes-desk";

it("sends one line for each student", () => {
  const batch = new Map<string, NoteValue>([[noteId("a", "r:neat"), 4], [noteId("b", "headComment"), "Well done"], [noteId("a", "teacherComment"), "Good"], [noteId("a", "r:kind"), null]]);
  expect(toSend(batch)).toEqual([{ studentId: "a", ratings: { neat: 4, kind: null }, teacherComment: "Good" }, { studentId: "b", headComment: "Well done" }]);
});

it("changes one thing and leaves the rest", () => {
  const notes = { ratings: { neat: 4, kind: 2 }, teacherComment: "Good" };
  expect(withNote(notes, "r:neat", null)).toEqual({ ratings: { kind: 2 }, teacherComment: "Good" });
  expect(withNote(notes, "teacherComment", "Better")).toEqual({ ...notes, teacherComment: "Better" });
});

it("offers what was written before, not what is there now", () => {
  expect(usedComments(["Good work", "Good  work ", "Read more", undefined, ""], "Read more")).toEqual(["Good work"]);
});

it("lets a comment be empty but not hold a phone number", () => {
  expect(commentProblem("  ")).toBeNull();
  expect(commentProblem("Call 0803 123 4567")).toMatch(/phone number/);
  expect(commentProblem("x".repeat(300))).toMatch(/240/);
});
