/** The register: one for each class each school day (docs/schools-design.md §6.2). */
export type DayMark = "here" | "late" | "absent";

export interface Register {
  schoolId: string;
  classId: string;
  /** ISO date where the school is. */
  day: string;
  /** Everyone who was on the class list when it was taken. */
  marks: Record<string, DayMark>;
  /** Staff id of whoever last took or changed it. */
  takenBy: string;
  takenAt: string;
}
