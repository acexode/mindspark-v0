import { foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex } from "drizzle-orm/pg-core";
import { schoolClasses, schools, schoolStudents } from "./school-schema";

/**
 * The school's own records: results, registers and notices (docs/schools-design.md §6). Shapes are in
 * lib/domain/school-results, school-days and notices. They belong to the school, not to the student: they point at the row
 * on the class list, never at an account, and stay when an account is deleted. As in school-schema.ts, rows point at each
 * other through `school_id`, and everything goes through `forSchool(id)`.
 *
 * Classes and students with records can't be deleted (no cascade), so a slip of the hand can't take a term's results along.
 */
const at = (name: string) => timestamp(name, { withTimezone: true, mode: "string" });
const now = (name: string) => at(name).notNull().defaultNow();
const schoolId = () =>
  text("school_id")
    .notNull()
    .references(() => schools.id, { onDelete: "cascade" });

/** One class's results for one term: ResultSheet. */
export const schoolResultSheets = pgTable(
  "school_result_sheets",
  {
    id: text("id").primaryKey(),
    schoolId: schoolId(),
    classId: text("class_id").notNull(),
    year: text("year").notNull(),
    term: integer("term").notNull(),
    scheme: jsonb("scheme").notNull(),
    status: text("status").notNull().default("open"),
    handedIn: jsonb("handed_in").notNull().default({}),
    nextTermStarts: text("next_term_starts"),
    approvedAt: at("approved_at"),
    approvedBy: text("approved_by"),
    publishedAt: at("published_at"),
    createdAt: now("created_at"),
  },
  (t) => [
    unique("school_result_sheets_in_school").on(t.schoolId, t.id),
    uniqueIndex("school_result_sheets_once").on(t.classId, t.year, t.term),
    index("school_result_sheets_term_idx").on(t.schoolId, t.year, t.term),
    foreignKey({ name: "school_result_sheets_class_fk", columns: [t.schoolId, t.classId], foreignColumns: [schoolClasses.schoolId, schoolClasses.id] }),
  ],
);

/** One student's marks in one subject. */
export const schoolScores = pgTable(
  "school_scores",
  {
    schoolId: schoolId(),
    sheetId: text("sheet_id").notNull(),
    subjectKey: text("subject_key").notNull(),
    studentId: text("student_id").notNull(),
    marks: jsonb("marks").notNull().default({}),
    updatedAt: now("updated_at"),
  },
  (t) => [
    primaryKey({ columns: [t.sheetId, t.subjectKey, t.studentId] }),
    index("school_scores_student_idx").on(t.studentId),
    foreignKey({ name: "school_scores_sheet_fk", columns: [t.schoolId, t.sheetId], foreignColumns: [schoolResultSheets.schoolId, schoolResultSheets.id] }),
    foreignKey({ name: "school_scores_student_fk", columns: [t.schoolId, t.studentId], foreignColumns: [schoolStudents.schoolId, schoolStudents.id] }),
  ],
);

/** Ratings and comments while the sheet is open; the finished card once it is published. */
export const schoolReportCards = pgTable(
  "school_report_cards",
  {
    schoolId: schoolId(),
    sheetId: text("sheet_id").notNull(),
    studentId: text("student_id").notNull(),
    notes: jsonb("notes").notNull().default({}),
    card: jsonb("card"),
  },
  (t) => [
    primaryKey({ columns: [t.sheetId, t.studentId] }),
    index("school_report_cards_student_idx").on(t.studentId),
    foreignKey({ name: "school_report_cards_sheet_fk", columns: [t.schoolId, t.sheetId], foreignColumns: [schoolResultSheets.schoolId, schoolResultSheets.id] }),
    foreignKey({ name: "school_report_cards_student_fk", columns: [t.schoolId, t.studentId], foreignColumns: [schoolStudents.schoolId, schoolStudents.id] }),
  ],
);

export const schoolRegisters = pgTable(
  "school_registers",
  {
    schoolId: schoolId(),
    classId: text("class_id").notNull(),
    day: text("day").notNull(),
    /** Student id -> "here", "late" or "absent". */
    marks: jsonb("marks").notNull(),
    takenBy: text("taken_by").notNull(),
    takenAt: now("taken_at"),
  },
  (t) => [
    primaryKey({ columns: [t.classId, t.day] }),
    index("school_registers_day_idx").on(t.schoolId, t.day),
    foreignKey({ name: "school_registers_class_fk", columns: [t.schoolId, t.classId], foreignColumns: [schoolClasses.schoolId, schoolClasses.id] }),
  ],
);

export const schoolNotices = pgTable(
  "school_notices",
  {
    id: text("id").primaryKey(),
    schoolId: schoolId(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    audience: jsonb("audience").notNull(),
    byName: text("by_name").notNull(),
    createdAt: now("created_at"),
    withdrawnAt: at("withdrawn_at"),
  },
  (t) => [unique("school_notices_in_school").on(t.schoolId, t.id), index("school_notices_school_idx").on(t.schoolId, t.createdAt)],
);

/** Who has opened a notice, so it stops being new. The school is only ever told how many. */
export const schoolNoticeReads = pgTable(
  "school_notice_reads",
  {
    schoolId: schoolId(),
    noticeId: text("notice_id").notNull(),
    profileId: text("profile_id").notNull(),
    readAt: now("read_at"),
  },
  (t) => [
    primaryKey({ columns: [t.noticeId, t.profileId] }),
    index("school_notice_reads_profile_idx").on(t.profileId),
    foreignKey({ name: "school_notice_reads_notice_fk", columns: [t.schoolId, t.noticeId], foreignColumns: [schoolNotices.schoolId, schoolNotices.id] }).onDelete("cascade"),
  ],
);
