import { expect, it } from "vitest";
import { attendanceTotals, daysOf } from "./count";

it("counts late as present, and leaves out days before they joined", () => {
  const days = [{ marks: { ada: "here", obi: "late" } }, { marks: { ada: "absent", obi: "here" } }, { marks: { ada: "here" } }] as const;
  expect(attendanceTotals(days, "ada")).toEqual({ opened: 3, present: 2, late: 0, absent: 1 });
  expect(attendanceTotals(days, "obi")).toEqual({ opened: 2, present: 2, late: 1, absent: 0 });
});

it("counts a day once for someone who changed class in the middle of it", () => {
  const gold = { day: "2026-10-05", marks: { ada: "absent" as const }, takenAt: "2026-10-05T07:00:00.000Z" };
  const silver = { day: "2026-10-05", marks: { ada: "late" as const }, takenAt: "2026-10-05T09:00:00.000Z" };
  const next = { day: "2026-10-06", marks: { ada: "here" as const }, takenAt: "2026-10-06T07:00:00.000Z" };
  const other = { day: "2026-10-01", marks: { obi: "here" as const }, takenAt: "2026-10-01T07:00:00.000Z" };
  expect(daysOf([next, silver, gold, other], "ada")).toEqual([silver, next]);
});
