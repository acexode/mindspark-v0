import { describe, expect, it } from "vitest";
import { attention } from "./attention";
import { grantWords, isOnlyAdmin, onDeparture } from "./staff-rules";

const staff = (id: string, admin: boolean, leftAt: string | null = null) => ({ id, admin, leftAt });

describe("a school always has an administrator", () => {
  it("counts only those still there", () => {
    expect(isOnlyAdmin([staff("a", true), staff("b", false), staff("c", true, "2026-01-01")], "a")).toBe(true);
    expect(isOnlyAdmin([staff("a", true), staff("b", true)], "a")).toBe(false);
    expect(isOnlyAdmin([staff("a", true), staff("b", false)], "b")).toBe(false);
  });
  it("stops the last one deleting their account while anyone else is there", () => {
    expect(onDeparture("approved", [staff("a", true), staff("b", false)], "a", 0)).toBe("blocked");
    expect(onDeparture("approved", [staff("a", true)], "a", 12)).toBe("blocked");
    expect(onDeparture("approved", [staff("a", true)], "a", 0)).toBe("closes");
    expect(onDeparture("waiting", [staff("a", true)], "a", 0)).toBe("closes");
    expect(onDeparture("approved", [staff("a", true), staff("b", true)], "a", 12)).toBe("leaves");
  });
});

it("says what an invitation gives, leaving out what is gone", () => {
  const names = { classes: new Map([["c", "SS2 Gold"]]), subjects: new Map([["m", "Mathematics"]]) };
  expect(grantWords({ kind: "staff", name: "x", admin: false }, names)).toBe("a teacher");
  expect(grantWords({ kind: "staff", name: "x", admin: true, classTeacherOf: "c", teaches: [{ classId: "c", subjectKey: "m" }, { classId: "gone", subjectKey: "m" }] }, names)).toBe("an administrator, class teacher of SS2 Gold and teaching Mathematics to SS2 Gold");
});

describe("what needs doing", () => {
  const now = Date.parse("2026-12-24T09:00:00Z");
  const calm = { classes: [{ id: "c", name: "SS2 Gold", classTeacherId: "t" }], teaching: [{ classId: "c", subjectKey: "m", staffId: "t" }], subjects: new Map([["m", "Mathematics"]]), withoutLogIn: 0, invites: [], calendar: { year: "2026/2027", term: 0, startsOn: "2026-09-07", endsOn: "2026-12-24" }, termName: "First term", today: "2026-12-24", now };
  const invite = (name: string, expiresAt: string) => ({ kind: "staff" as const, grant: { kind: "staff" as const, name, admin: false }, expiresAt, usedAt: null });
  const ids = (facts: Partial<Omit<typeof calm, "invites">> & { invites?: ReturnType<typeof invite>[] }) => attention({ ...calm, ...facts }).map((a) => a.id);

  it("is nothing when all is well, on the last day of term too", () => expect(ids({})).toEqual([]));
  it("names one class and counts many", () => {
    const one = attention({ ...calm, teaching: [{ classId: "c", subjectKey: "m", staffId: null }] });
    expect(one[0]).toMatchObject({ title: "SS2 Gold has no teacher for Mathematics", to: "/classes/c" });
    const classes = ["a", "b"].map((id) => ({ id, name: id.toUpperCase(), classTeacherId: null }));
    const two = attention({ ...calm, classes, teaching: classes.map((c) => ({ classId: c.id, subjectKey: "m", staffId: null })) });
    expect(two.map((a) => a.title)).toEqual(["2 classes have subjects nobody teaches", "2 classes have no class teacher"]);
  });
  it("says which invitations are running out or have", () => {
    expect(ids({ invites: [invite("Mr Bello", "2026-12-30T09:00:00Z")] })).toEqual([]);
    expect(attention({ ...calm, invites: [invite("Mr Bello", "2026-12-25T09:00:00Z")] })[0]!.why).toContain("Mr Bello");
    expect(attention({ ...calm, invites: [invite("Mr Bello", "2026-12-20T09:00:00Z")] })[0]!.title).toBe("1 invitation ran out");
  });
  it("notices students with no log-in, a term that is over and one never set", () => {
    expect(ids({ withoutLogIn: 3, today: "2026-12-25" })).toEqual(["log-ins", "calendar"]);
    expect(ids({ calendar: null as never })).toEqual(["calendar"]);
    expect(ids({ classes: [], teaching: [] })).toEqual(["classes"]);
  });
});
