import { expect, it, vi } from "vitest";
import type { Register } from "@/lib/domain/school-days/types";

vi.mock("server-only", () => ({}));
const { attendanceFor } = await import("./totals");

const register = (classId: string, day: string, marks: Register["marks"], hour = "08"): Register => ({ schoolId: "s", classId, day, marks, takenBy: "t", takenAt: `${day}T${hour}:00:00.000Z` });

it("adds up a term across two classes, and answers for everyone asked about", async () => {
  const registers = vi.fn(async () => [
    register("gold", "2026-10-05", { ada: "absent", obi: "here" }),
    register("silver", "2026-10-05", { ada: "here" }, "10"),
    register("silver", "2026-10-06", { ada: "late" }),
  ]);
  const totals = await attendanceFor({ registers }, { studentIds: ["ada", "obi", "new"], from: "2026-10-01", to: "2026-12-18" });
  expect(registers).toHaveBeenCalledWith({ from: "2026-10-01", to: "2026-12-18" });
  expect(Object.fromEntries(totals)).toEqual({
    ada: { opened: 2, present: 2, late: 1, absent: 0 },
    obi: { opened: 1, present: 1, late: 0, absent: 0 },
    new: { opened: 0, present: 0, late: 0, absent: 0 },
  });
});

it("asks for nothing when nobody is named", async () => {
  const registers = vi.fn(async () => []);
  expect((await attendanceFor({ registers }, { studentIds: [], from: "2026-10-01", to: "2026-10-02" })).size).toBe(0);
  expect(registers).not.toHaveBeenCalled();
});
