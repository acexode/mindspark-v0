import { expect, it } from "vitest";
import { attendanceTotals } from "./count";

it("counts late as present, and leaves out days before they joined", () => {
  const days = [{ marks: { ada: "here", obi: "late" } }, { marks: { ada: "absent", obi: "here" } }, { marks: { ada: "here" } }] as const;
  expect(attendanceTotals(days, "ada")).toEqual({ opened: 3, present: 2, late: 0, absent: 1 });
  expect(attendanceTotals(days, "obi")).toEqual({ opened: 2, present: 2, late: 1, absent: 0 });
});
