import { describe, expect, it } from "vitest";
import { analyseTest, leadWords } from "./analysis";
import { addForEveryone, addForSome, attemptStatus, canReopen, endedNow, MAX_EXTRA, minutesUsed, staleProblem, timeIsUp, waitingUntil, type Given, type GivenToSome } from "./extra-time";
import { overviewOf } from "./overview";
import { attemptEnd, closesFor, forStudent, GRACE_MS, resultsAt, testState } from "./schedule";
import type { ClassTest, TestAttempt } from "./types";

const MIN = 60_000;
const NOW = Date.parse("2026-12-22T09:00:00.000Z");
const m = (minutes: number) => NOW + minutes * MIN;
const iso = (minutes: number) => new Date(m(minutes)).toISOString();

/** Open from minute 0 to 60, twenty minutes each. */
const test: ClassTest = { id: "t", classId: "c", title: "T", subjectId: "s", subtopicIds: [], questionIds: ["q1", "q2"], replaced: [], status: "set", minutes: 20, opensAt: iso(0), closesAt: iso(60), createdAt: iso(0) };
const attempt = (profileId: string, over: Partial<TestAttempt> = {}): TestAttempt => ({ testId: "t", classId: "c", profileId, paper: [], startedAt: iso(0), deadline: iso(20), answers: { q1: "a" }, flagged: [], ...over });
const all = (r: Given | string) => (expect(r).toBeTypeOf("object"), r as Given);
const some = (r: GivenToSome | string) => (expect(r).toBeTypeOf("object"), r as GivenToSome);

describe("time for everyone", () => {
  it("moves closing time and gives those in the middle of it the same minutes", () => {
    const attempts = [attempt("ada"), attempt("bola", { submittedAt: iso(9), endedBy: "student" }), attempt("chidi", { deadline: iso(10) })];
    const r = all(addForEveryone(test, attempts, 15, m(10)));
    expect(r.test).toMatchObject({ closesAt: iso(75), extra: { times: 1, minutes: 15, people: {} } });
    expect(r.attempts).toEqual([{ ...attempts[0], deadline: iso(35), extraMinutes: 15 }]); // Chidi's own time ended this very moment
  });
  it("adds to time cut short by closing, counted from where it really ended", () => {
    const r = all(addForEveryone(test, [attempt("ada", { startedAt: iso(50), deadline: iso(60) })], 10, m(59)));
    expect(r.attempts[0]).toMatchObject({ deadline: iso(70) });
    expect(attemptEnd(r.attempts[0]!, r.test)).toBe(m(70));
  });
  it("adds up when used again, up to the most", () => {
    const once = all(addForEveryone(test, [attempt("ada")], 60, m(1)));
    const twice = all(addForEveryone(once.test, once.attempts, 60, m(2)));
    expect(twice.test).toMatchObject({ closesAt: iso(180), extra: { times: 2, minutes: MAX_EXTRA } });
    expect(twice.attempts[0]).toMatchObject({ deadline: iso(140), extraMinutes: 120 });
    expect(addForEveryone(twice.test, twice.attempts, 10, m(3))).toContain("2 hours");
  });
  it("is refused before opening, from closing time on, and for minutes nobody was offered", () => {
    expect(addForEveryone(test, [], 15, m(0) - 1)).toContain("isn't open");
    expect(addForEveryone(test, [], 15, m(60) - 1)).toBeTypeOf("object");
    expect(addForEveryone(test, [], 15, m(60))).toContain("isn't open");
    for (const odd of [0, -15, 7, Number.NaN, 1e9]) expect(addForEveryone(test, [], odd, m(1))).toContain("Choose");
  });
  it("comes on top of time a student already has of their own", () => {
    const own = some(addForSome(test, [attempt("ada", { startedAt: iso(45), deadline: iso(60) })], ["ada"], 10, m(50)));
    const r = all(addForEveryone(own.test, own.attempts, 15, m(55)));
    expect(r.attempts[0]).toMatchObject({ deadline: iso(85), extraMinutes: 25 });
    expect(attemptEnd(r.attempts[0]!, r.test)).toBe(m(85));
    expect(resultsAt(r.test)).toBe(m(85) + GRACE_MS);
  });
});

describe("two screens at once", () => {
  it("lets only the first add time, and asks again when the answers came out in between", () => {
    const seen = { times: 0, answersOut: false };
    expect(staleProblem(test, seen, m(1))).toBeNull();
    const { test: next } = all(addForEveryone(test, [], 15, m(1)));
    expect(staleProblem(next, seen, m(1))).toContain("already been added");
    expect(staleProblem(next, { ...seen, times: 1 }, m(2))).toBeNull();
    expect(staleProblem(test, seen, resultsAt(test) - 1)).toBeNull();
    expect(staleProblem(test, seen, resultsAt(test))).toContain("classmates can now see");
    expect(staleProblem(test, { times: 0, answersOut: true }, resultsAt(test))).toBeNull();
  });
});

describe("time for named students", () => {
  it("tells time running out from handing in, also on attempts from before this was recorded", () => {
    expect(attemptStatus(null, test, m(1))).toBe("not-started");
    expect(attemptStatus(attempt("a"), test, m(20) - 1)).toBe("working");
    expect(attemptStatus(attempt("a"), test, m(20))).toBe("cut-off");
    expect(attemptStatus(attempt("a", { submittedAt: iso(20), endedBy: "time" }), test, m(21))).toBe("cut-off");
    expect(attemptStatus(attempt("a", { submittedAt: iso(20), endedBy: "student" }), test, m(21))).toBe("handed-in");
    expect(attemptStatus(attempt("a", { submittedAt: iso(20) }), test, m(21))).toBe("cut-off");
    expect(attemptStatus(attempt("a", { submittedAt: iso(19) }), test, m(21))).toBe("handed-in");
  });
  it("never lets back in a student who handed in, even among others", () => {
    const attempts = [attempt("ada", { submittedAt: iso(5), endedBy: "student" }), attempt("bola")];
    expect(addForSome(test, attempts, ["ada"], 15, m(30))).toContain("handed it in themselves");
    expect(some(addForSome(test, attempts, ["ada", "bola"], 15, m(30)))).toMatchObject({ given: ["bola"], skipped: ["ada"] });
  });
  it("carries on from now with answers kept, marks gone, and what was counted remembered", () => {
    const cut = attempt("ada", { submittedAt: iso(20), endedBy: "time", marks: { q1: true, q2: false }, countedAt: iso(61) });
    const r = some(addForSome(test, [cut], ["ada"], 15, m(90)));
    expect(r.attempts[0]).toEqual({ ...attempt("ada"), deadline: iso(105), extraMinutes: 15, counted: ["q1"], satMs: 20 * MIN, resumedAt: iso(90) });
    expect(r.test.closesAt).toBe(test.closesAt);
    expect(r.test.extra?.resultsHeldUntil).toBeUndefined(); // already out, and they stay out
    expect(testState(r.test, m(90))).toBe("closed");
    const mine = forStudent(r.test, "ada", false);
    expect([testState(mine, m(105) - 1), testState(mine, m(105)), testState(mine, m(105) + GRACE_MS)]).toEqual(["open", "closing", "closed"]);
    expect(testState(forStudent(r.test, "bola", false), m(90))).toBe("closed");
    expect(minutesUsed({ ...r.attempts[0]!, submittedAt: iso(100) })).toBe(30);
  });
  it("can be given twice, on top while it runs and afresh once it has run out", () => {
    const first = some(addForSome(test, [attempt("ada")], ["ada"], 10, m(30)));
    const running = some(addForSome(first.test, first.attempts, ["ada"], 10, m(35)));
    expect(running.attempts[0]).toMatchObject({ deadline: iso(50), extraMinutes: 20, satMs: 20 * MIN, resumedAt: iso(30) });
    const again = some(addForSome(running.test, running.attempts, ["ada"], 10, m(80)));
    expect(again.attempts[0]).toMatchObject({ deadline: iso(90), extraMinutes: 30, satMs: 40 * MIN, resumedAt: iso(80) });
    expect(again.test.extra).toMatchObject({ times: 3, people: { ada: { minutes: 30, until: iso(90) } } });
  });
  it("gives a student who never started longer to do so", () => {
    expect(closesFor(some(addForSome(test, [], ["ada"], 15, m(30))).test, "ada")).toBe(m(75));
    expect(closesFor(some(addForSome(test, [], ["ada"], 15, m(100))).test, "ada")).toBe(m(115));
  });
  it("stops at the most for one student", () => {
    let r: Given = some(addForSome(test, [attempt("ada")], ["ada"], 60, m(1)));
    r = some(addForSome(r.test, r.attempts, ["ada"], 60, m(2)));
    expect(addForSome(r.test, r.attempts, ["ada"], 10, m(3))).toContain("2 hours");
  });
  it("holds the class's results when it runs past closing, and only then", () => {
    const within = some(addForSome(test, [attempt("ada")], ["ada"], 10, m(30)));
    expect(resultsAt(within.test)).toBe(resultsAt(test));
    const past = some(addForSome(test, [attempt("ada")], ["ada"], 30, m(50)));
    expect(testState(past.test, m(60))).toBe("closing");
    expect(waitingUntil(past.test, m(60))).toBe(m(80));
    expect(testState(past.test, m(80) + GRACE_MS)).toBe("closed");
    // The last half minute counts as before: nothing has been shown yet.
    expect(resultsAt(some(addForSome(test, [attempt("ada")], ["ada"], 10, resultsAt(test) - 1)).test)).toBe(m(70) + 2 * GRACE_MS - 1);
    expect(waitingUntil(test, m(60))).toBeNull();
  });
  it("is offered from opening until a week after closing", () => {
    expect(canReopen({ ...test, status: "draft" }, m(1))).toBe(false);
    expect(canReopen(test, m(-1))).toBe(false);
    expect(canReopen(test, m(60 + 7 * 1440) - 1)).toBe(true);
    expect(canReopen(test, m(60 + 7 * 1440))).toBe(false);
    expect(addForSome(test, [], ["ada"], 15, m(60 + 7 * 1440))).toContain("7 days");
    expect(addForSome(test, [], [], 15, m(1))).toContain("at least one");
  });
  it("ends with everything else when the teacher ends the test", () => {
    const given = some(addForSome(test, [attempt("ada")], ["ada"], 60, m(50)));
    const over = endedNow(given.test, m(70));
    expect(over.closesAt).toBe(iso(60));
    expect(attemptEnd(given.attempts[0]!, over)).toBe(m(70));
    expect(testState(over, m(70) + GRACE_MS)).toBe("closed");
  });
});

describe("a clock running out", () => {
  it("is believed at the end or a moment before, and not when time was added", () => {
    expect(timeIsUp(attempt("ada"), test, m(20) - 600)).toBe(true);
    const r = all(addForEveryone(test, [attempt("ada")], 10, m(19)));
    expect(timeIsUp(r.attempts[0]!, r.test, m(20))).toBe(false);
  });
});

describe("results while someone is still working", () => {
  const questions = ["q1", "q2"].map((id, i) => ({ id, number: i + 1, subtopicId: "x" }));
  const sat = (name: string, right: boolean, extraMinutes?: number) => ({ memberId: name, name, attempt: { marks: { q1: right, q2: right }, answers: { q1: "a", q2: "a" }, startedAt: iso(0), submittedAt: iso(20), extraMinutes } });
  const a = analyseTest([sat("Ada", true, 15), { memberId: "Bola", name: "Bola", until: iso(90) }, { memberId: "Chidi", name: "Chidi" }], questions, (id) => id);
  it("leaves them out of the figures, without calling them absent or in need of help", () => {
    expect(a).toMatchObject({ average: 100, help: [], absent: [{ name: "Chidi" }], working: [{ name: "Bola", until: iso(90) }] });
    expect(a.students[0]).toMatchObject({ extra: 15 });
    expect(leadWords(analyseTest([{ memberId: "Bola", name: "Bola", until: iso(90) }], questions, (id) => id), (id) => id)).toBe("Nobody has finished yet.");
  });
  it("puts neither a mark nor an absence in the mark book", () => {
    const missed = analyseTest([sat("Ada", true)], questions, (id) => id);
    const view = overviewOf([{ id: "t1", title: "t1", closesAt: iso(0), analysis: missed }, { id: "t2", title: "t2", closesAt: iso(60), analysis: a }], ["Ada", "Bola"].map((name) => ({ id: name, name, joinedAt: iso(-1) })));
    expect(view.rows).toEqual([
      { memberId: "Ada", name: "Ada", cells: [100, 100], extra: [0, 15], average: 100, note: null },
      { memberId: "Bola", name: "Bola", cells: ["absent", "working"], extra: [0, 0], average: null, note: null },
    ]);
  });
});
