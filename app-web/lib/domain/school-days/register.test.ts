import { describe, expect, it } from "vitest";
import { attendanceLine, changesIn, changeSaid, dayProblem, isDay, isWeekend, rosterOf, tally, usualDays } from "./register";

const calendar = { year: "2026/2027", term: 0, startsOn: "2026-09-14", endsOn: "2026-12-18" };
const today = "2026-10-05"; // a Monday

describe("which days", () => {
  it("takes today and earlier days of the term, and says why not for any other", () => {
    expect(dayProblem(today, { calendar, today })).toBeNull();
    expect(dayProblem("2026-09-14", { calendar, today })).toBeNull();
    expect(dayProblem("2026-10-06", { calendar, today })).toMatch(/hasn't come/);
    expect(dayProblem("2026-09-11", { calendar, today })).toMatch(/before the term/);
    expect(dayProblem("2026-09-10", { calendar, today: "2026-09-10" })).toMatch(/starts on Mon,? 14 Sept? 2026/);
    expect(dayProblem("2026-12-19", { calendar, today: "2027-01-02" })).toMatch(/ended/);
    expect(dayProblem(today, { calendar: null, today })).toMatch(/hasn't set/);
  });
  it("knows a real date from a made-up one, and a weekend", () => {
    expect([isDay("2026-10-05"), isDay("2026-02-31"), isDay("5 October"), isDay("2026-13-01"), isDay(null)]).toEqual([true, false, false, false, false]);
    expect([isWeekend("2026-10-03"), isWeekend("2026-10-04"), isWeekend("2026-10-05")]).toEqual([true, true, false]);
  });
  it("lists weekdays so far, newest first, and none after the term", () => {
    expect(usualDays(calendar, "2026-09-21")).toEqual(["2026-09-21", "2026-09-18", "2026-09-17", "2026-09-16", "2026-09-15", "2026-09-14"]);
    expect(usualDays(calendar, "2027-02-01")[0]).toBe("2026-12-18");
    expect(usualDays(calendar, "2026-09-01")).toEqual([]);
  });
});

describe("whose names are on it", () => {
  const s = (id: string, createdAt: string, extra: object = {}) => ({ id, classId: "gold", leftAt: null, createdAt, ...extra });
  const students = [s("ada", "2026-09-10"), s("obi", "2026-10-02"), s("gone", "2026-09-10", { classId: null, leftAt: "2026-09-30" }), s("other", "2026-09-10", { classId: "silver" })];
  const ask = (day: string, taken: Record<string, "here" | "absent"> | null, list = students) => rosterOf({ day, today, classId: "gold", taken: taken && { marks: taken }, students: list, dayOf: (iso) => iso.slice(0, 10) });

  it("today: the class as it is now", () => expect(ask(today, null)).toEqual(["ada", "obi"]));
  it("today, already taken: those names and anyone added since", () => expect(ask(today, { ada: "here" })).toEqual(["ada", "obi"]));
  it("an earlier day: the names it was taken with, even of someone who has left", () => expect(ask("2026-09-20", { ada: "here", gone: "absent" })).toEqual(["ada", "gone"]));
  it("an earlier day filled in later: not someone who joined after it", () => expect(ask("2026-09-20", null)).toEqual(["ada"]));
  it("but everyone, when the whole list was typed in after it", () => expect(ask("2026-09-20", null, [s("ada", "2026-10-01"), s("obi", "2026-10-02")])).toEqual(["ada", "obi"]));
});

it("counts, and says what changed by name", () => {
  expect(tally(["here", "late", "here", "absent"])).toEqual({ here: 2, late: 1, absent: 1 });
  const changes = changesIn({ ada: "absent", obi: "here" }, { ada: "late", obi: "here", new: "here" });
  expect(changes).toEqual([{ id: "ada", from: "absent", to: "late" }, { id: "new", from: null, to: "here" }]);
  expect(changeSaid("SS2 Gold", today, changes, (id) => id)).toMatch(/^Changed SS2 Gold's register for Mon,? 5 Oct 2026\. ada: absent to late; new: here\.$/);
  const many = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, from: "here" as const, to: "absent" as const }));
  expect(changeSaid("SS2", today, many, (id) => id)).toMatch(/s5: here to absent, and 2 more\.$/);
});

it("tells a student and a parent the same thing", () => {
  expect(attendanceLine({ opened: 0, present: 0, late: 0 })).toBe("No register has been taken yet this term.");
  expect(attendanceLine({ opened: 43, present: 41, late: 2 }, "Ada")).toBe("Ada was in school on 41 of the 43 days the register was taken this term. Late twice.");
  expect(attendanceLine({ opened: 9, present: 9, late: 0 })).toBe("You were in school on all 9 days the register was taken this term.");
  expect(attendanceLine({ opened: 1, present: 0, late: 0 })).toBe("You were in school on 0 of the 1 day the register was taken this term.");
});
