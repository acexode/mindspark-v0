import { describe, expect, it } from "vitest";
import { getCountries } from "@/lib/content/countries";
import { armProblem, planClasses, readArms } from "./arms";
import { calendarErrors, schoolYears } from "./calendar";
import { phoneProblem, readSchoolDetails, schoolDetailErrors } from "./form";
import { setupView } from "./setup";
import { planSubjects, subjectKey, subjectsForNewClass, type OfferedSubject } from "./subjects";
import type { SchoolClass, Teaching } from "./types";

const country = getCountries().find((c) => c.code === "NG")!;

describe("the school's phone number, which we call", () => {
  it.each(["0803 555 0142", "+234 803 555 0142", "2348035550142", "(0803) 555-0142"])("takes %s", (raw) => expect(phoneProblem(raw, country)).toBeNull());
  it.each(["", "12345", "0803 555 0142 99 88", "+44 20 7946 0958", "call me"])("refuses %j", (raw) => expect(phoneProblem(raw, country)).toEqual(expect.any(String)));
});

it("checks a school's details against its own country's list of places", () => {
  const good = readSchoolDetails({ name: "  Crescent   College ", region: "Kano", town: "Kano", phone: "08035550142" });
  expect(good.name).toBe("Crescent College");
  expect(schoolDetailErrors(good, country)).toEqual({});
  expect(Object.keys(schoolDetailErrors({ name: "see www.spam.com", region: "Ontario", town: "", phone: "" }, country)).sort()).toEqual(["name", "phone", "region", "town"]);
});

describe("classes from ticks and arms", () => {
  it("reads arms however they are typed", () => {
    expect(readArms("A, B , a,, C")).toEqual(["A", "B", "C"]);
    expect(readArms("A B C")).toEqual(["A", "B", "C"]);
    expect(readArms("Gold / Blue")).toEqual(["Gold", "Blue"]);
    expect(readArms("Gold Star")).toEqual(["Gold Star"]);
    expect(readArms("  ")).toEqual([]);
    expect(armProblem("http://x.co")).toEqual(expect.any(String));
  });
  it("makes every pair once, in school order, and leaves out what is there", () => {
    const { add, there } = planClasses(["SS1", "JSS1"], ["A", "B"], [{ level: "JSS1", arm: "a" }], ["JSS1", "SS1"]);
    expect(add).toEqual([{ level: "JSS1", arm: "B" }, { level: "SS1", arm: "A" }, { level: "SS1", arm: "B" }]);
    expect(there).toEqual([{ level: "JSS1", arm: "A" }]);
    expect(planClasses(["SS1"], [], [], ["SS1"]).add).toEqual([{ level: "SS1", arm: "" }]);
  });
});

it("offers the years round today and refuses dates that can't be a term", () => {
  expect(schoolYears("2026-12-24").now).toBe("2026/2027");
  expect(schoolYears("2027-05-01").now).toBe("2026/2027");
  const fine = { year: "2026/2027", term: 1, startsOn: "2027-01-11", endsOn: "2027-04-09" };
  expect(calendarErrors(fine, 3, "Session")).toEqual({});
  expect(calendarErrors({ ...fine, endsOn: "2027-01-02" }, 3, "Session")).toHaveProperty("endsOn");
  expect(calendarErrors({ ...fine, startsOn: "2017-01-11", endsOn: "2017-04-09" }, 3, "Session")).toHaveProperty("startsOn");
  expect(calendarErrors({ year: "2026/2030", term: 9, startsOn: "", endsOn: "" }, 3, "Session")).toMatchObject({ year: expect.any(String), term: expect.any(String), startsOn: expect.any(String), endsOn: expect.any(String) });
});

it("carries the set-up on from where it stopped, and locks people until the school is approved", () => {
  const waiting = setupView({ status: "waiting", setup: { calendar: "skipped", classes: "done" } }, 0);
  expect(waiting.steps.map((s) => s.state)).toEqual(["skipped", "done", "todo", "locked", "locked"]);
  expect(waiting).toMatchObject({ next: "subjects", finished: false });
  expect(setupView({ status: "waiting", setup: { calendar: "done", classes: "done", subjects: "done" } }, 0)).toMatchObject({ next: null, finished: false });
  expect(setupView({ status: "approved", setup: { calendar: "skipped", classes: "done", subjects: "done", staff: "skipped" } }, 3)).toMatchObject({ next: null, finished: true });
});

describe("the subjects table", () => {
  const offered: OfferedSubject[] = [{ subjectId: "sec.mathematics", name: "Mathematics", levels: ["JSS1", "SS1"] }, { subjectId: "sec.physics", name: "Physics", levels: ["SS1"] }];
  const klass = (id: string, level: string): SchoolClass => ({ id, level, arm: "", schoolId: "s", classTeacherId: null, createdAt: "" });
  const row = (classId: string, subject: string): Teaching => ({ id: `${classId}-${subject}`, classId, subjectKey: subject, schoolId: "s", staffId: null, roomId: null, createdAt: "" });
  const classes = [klass("j", "JSS1"), klass("s", "SS1")];
  const now = { subjects: [{ key: "mathematics", name: "Mathematics", subjectId: "sec.mathematics" }], classes, teaching: [row("j", "mathematics")], offered };

  it("adds, takes off and leaves alone exactly what was ticked", () => {
    const plan = planSubjects(
      [
        { key: "mathematics", name: "Mathematics", taught: true, levels: { SS1: true } },
        { subjectId: "sec.physics", name: "ignored", taught: true, levels: { JSS1: false, SS1: true } },
        { name: "Tahfeez", taught: true, levels: { JSS1: true } },
      ],
      now,
    );
    if (typeof plan === "string") throw new Error(plan);
    expect(plan.add).toEqual([{ classId: "s", subjectKey: "mathematics" }, { classId: "s", subjectKey: "physics" }, { classId: "j", subjectKey: "tahfeez" }]);
    expect(plan.remove).toEqual([]);
    expect(plan.subjects.map((s) => [s.key, s.subjectId])).toEqual([["mathematics", "sec.mathematics"], ["physics", "sec.physics"], ["tahfeez", undefined]]);
  });
  it("gives a typed name that is one of ours its lessons, and refuses a subject that isn't ours under a made-up id", () => {
    const typed = planSubjects([{ name: "physics", taught: true, levels: {} }], now);
    expect(typeof typed === "string" ? typed : typed.subjects[1]).toMatchObject({ subjectId: "sec.physics", name: "Physics" });
    expect(planSubjects([{ subjectId: "ug.anatomy", name: "Anatomy", taught: true, levels: {} }], now)).toEqual(expect.any(String));
  });
  it("lists every class that loses an unticked subject", () => {
    const plan = planSubjects([{ key: "mathematics", name: "Mathematics", taught: false, levels: {} }], now);
    expect(plan).toMatchObject({ subjects: [], remove: [{ classId: "j" }] });
  });
  it("starts a new class like its level, or with what suits it", () => {
    expect(subjectsForNewClass("JSS1", { ...now, subjects: [...now.subjects, { key: "physics", name: "Physics", subjectId: "sec.physics" }] })).toEqual(["mathematics"]);
    expect(subjectsForNewClass("SS1", { ...now, subjects: [...now.subjects, { key: "art", name: "Art" }] })).toEqual(["mathematics", "art"]);
  });
  it("makes keys that stay apart and survive accents", () => {
    expect(subjectKey("Français", new Set())).toBe("francais");
    expect(subjectKey("Civic Education", new Set(["civic-education"]))).toBe("civic-education-2");
    expect(subjectKey("العربية", new Set())).toBe("subject");
  });
});
