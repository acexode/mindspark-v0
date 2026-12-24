import { describe, expect, it } from "vitest";
import { weekWords, type WeekFacts } from "./week";

const TODAY = "2026-12-16";
const facts = (over: Partial<WeekFacts> = {}): WeekFacts => ({
  name: "Ada",
  today: TODAY,
  days: { studied: 4, answered: 38, last: TODAY },
  topics: { finished: ["Quadratic Equations"], wentWell: [], needsWork: "Fractions" },
  isNew: false,
  waitingToLogIn: false,
  onHoliday: false,
  exam: null,
  ...over,
});
const none = { finished: [], wentWell: [], needsWork: null };
const quiet = (last: string) => ({ studied: 0, answered: 0, last });

describe("a child's week in words", () => {
  it("says it the way the design asks for", () => {
    expect(weekWords(facts())).toEqual({
      kind: "studied",
      sentences: ["Ada studied on 4 days and finished Quadratic Equations.", "Fractions still needs work."],
      help: "Ask Ada to explain Fractions to you: that is the best practice there is.",
    });
  });

  it("one day is one day, and the questions stand in when no lesson stood out", () => {
    expect(weekWords(facts({ days: { studied: 1, answered: 1, last: TODAY }, topics: none }))?.sentences).toEqual(["Ada studied on 1 day and answered 1 question."]);
    expect(weekWords(facts({ days: { studied: 2, answered: 0, last: TODAY }, topics: none }))?.sentences).toEqual(["Ada studied on 2 days."]);
  });

  it("no activity ever: an invitation, not a complaint", () => {
    const week = weekWords(facts({ days: { studied: 0, answered: 0, last: null }, topics: none, isNew: true }))!;
    expect(week).toMatchObject({ kind: "not-started", sentences: ["Ada hasn't started studying here yet."], help: "Sit with Ada for ten minutes and open the first lesson together." });
    expect(weekWords(facts({ days: { studied: 0, answered: 0, last: null }, waitingToLogIn: true }))!.sentences).toEqual(["Ada hasn't logged in yet."]);
  });

  it("a first week says so", () => {
    expect(weekWords(facts({ isNew: true, topics: none }))).toMatchObject({ kind: "first-week", sentences: ["In the first week, Ada studied on 4 days and answered 38 questions."] });
  });

  it("a child who is well ahead is asked to teach, not to work harder", () => {
    const week = weekWords(facts({ topics: { finished: ["Vectors", "Matrices", "Surds"], wentWell: [], needsWork: null } }))!;
    expect(week.kind).toBe("ahead");
    expect(week.sentences).toEqual(["Ada studied on 4 days and finished Vectors, Matrices and 1 more lesson.", "Nothing needs extra work right now."]);
    expect(week.help).toBe("Ask Ada to teach you something from Vectors. Explaining it makes it stick.");
  });

  it("a quiet week is a quiet week; after two, a date says more", () => {
    expect(weekWords(facts({ days: quiet("2026-12-07") }))!.sentences).toEqual(["A quiet week: Ada hasn't studied here in the last 7 days.", "Some weeks are like that."]);
    expect(weekWords(facts({ days: quiet("2026-11-03") }))!.sentences).toEqual(["It has been quiet here. Ada last studied on 3 November."]);
  });

  it("holidays are for resting, and studying in one is noticed", () => {
    expect(weekWords(facts({ onHoliday: true, days: quiet("2026-12-07") }))).toMatchObject({ kind: "resting", help: expect.stringContaining("Rest is good") });
    expect(weekWords(facts({ onHoliday: true, topics: none }))!.sentences[0]).toBe("Ada studied on 4 days and answered 38 questions, even with school on holiday.");
  });

  it("exam season leads with the exam, and the day itself with a good breakfast", () => {
    const exam = { name: "UTME", date: "2027-01-08" };
    expect(weekWords(facts({ exam, topics: none }))).toMatchObject({ sentences: ["Ada studied on 4 days and answered 38 questions.", "The UTME is in 23 days."], help: expect.stringContaining("one practice paper this weekend") });
    expect(weekWords(facts({ exam, days: quiet("2026-12-07") }))!.sentences).toEqual(["Ada last studied here on 7 December.", "The UTME is in 23 days."]);
    expect(weekWords(facts({ exam: { name: "UTME", date: "2026-12-17" } }))!.help).toContain("early night");
    expect(weekWords(facts({ exam: { name: "UTME", date: "2027-04-15" }, topics: none }))!.sentences).toHaveLength(1); // months away
    expect(weekWords(facts({ exam: { name: "UTME", date: "2026-12-01" }, topics: none }))!.sentences).toHaveLength(1); // over
  });

  it("with no name given, it still reads as a sentence", () => {
    expect(weekWords(facts({ name: "Your child", topics: none }))!.sentences[0]).toBe("Your child studied on 4 days and answered 38 questions.");
  });

  it("only study days shared: nothing about any lesson", () => {
    const words = JSON.stringify(weekWords(facts({ topics: null })));
    expect(words).toContain("Ada studied on 4 days and answered 38 questions.");
    expect(words).not.toMatch(/Quadratic|Fractions/);
  });

  it("study days not shared: nothing that says when, or whether, they studied", () => {
    const week = weekWords(facts({ days: null }))!;
    expect(week.sentences).toEqual(["Ada shares their progress report with you.", "Fractions still needs work."]);
    expect(JSON.stringify(week)).not.toMatch(/\bday|week|studied/);
    expect(weekWords(facts({ days: null, topics: null }))).toBeNull();
  });

  it("never blames, compares or shouts, in any situation", () => {
    const days = [{ studied: 0, answered: 0, last: null }, quiet("2026-12-07"), quiet("2026-09-01"), { studied: 1, answered: 3, last: TODAY }, { studied: 7, answered: 200, last: TODAY }, null];
    const topics = [none, facts().topics, null];
    const exams = [null, { name: "UTME", date: "2026-12-16" }, { name: "UTME", date: "2027-01-08" }];
    for (const d of days)
      for (const t of topics)
        for (const exam of exams)
          for (const onHoliday of [true, false])
            for (const isNew of [true, false]) {
              const week = weekWords(facts({ days: d, topics: t, exam, onHoliday, isNew }));
              if (!week) continue;
              const text = [...week.sentences, week.help ?? ""].join(" ");
              expect(text).not.toMatch(/\bonly\b|failed|lazy|should have|behind|worse|better than|other (children|students)|average|!|undefined|null|NaN|\bhe\b|\bshe\b|\bhis\b|\bher\b/i);
              expect(week.sentences.length).toBeLessThanOrEqual(2);
              expect(week.sentences.every((s) => /\.$/.test(s))).toBe(true);
            }
  });
});
