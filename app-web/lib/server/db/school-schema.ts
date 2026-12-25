import { boolean, foreignKey, index, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Schools and parents (docs/schools-design.md). Shapes are in lib/domain/schools/types.ts.
 *
 * Every table under a school carries `school_id`, and rows that point at each other do so through it (the foreign keys on
 * two columns), so the database itself refuses a row that would join two schools. Reads and writes go through
 * `forSchool(id)` (lib/server/schools/repo.ts), which adds the school to every query.
 */
const at = (name: string) => timestamp(name, { withTimezone: true, mode: "string" });
const now = (name: string) => at(name).notNull().defaultNow();

export const schools = pgTable(
  "schools",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    country: text("country").notNull(),
    region: text("region").notNull(),
    town: text("town").notNull(),
    phone: text("phone").notNull(),
    /** "waiting" for the owner's phone call, "approved", "refused" or "closed". */
    status: text("status").notNull().default("waiting"),
    /** The subjects taught, in order: SchoolSubject[]. */
    subjects: jsonb("subjects").notNull().default([]),
    /** The year and term the school is in: SchoolCalendar, or null before set-up. */
    calendar: jsonb("calendar"),
    /** How it marks its results: ResultScheme[]. Empty until the school sets it. */
    schemes: jsonb("schemes").notNull().default([]),
    /** A small PNG data URL, as on the progress report. */
    logo: text("logo"),
    /** What else its report sheets say at the top: SchoolLetterhead. */
    letterhead: jsonb("letterhead").notNull().default({}),
    /** Which set-up steps were finished or skipped. */
    setup: jsonb("setup").notNull().default({}),
    decidedAt: at("decided_at"),
    decidedBy: text("decided_by"),
    createdAt: now("created_at"),
  },
  (t) => [index("schools_status_idx").on(t.status, t.createdAt)],
);

const schoolId = () =>
  text("school_id")
    .notNull()
    .references(() => schools.id, { onDelete: "cascade" });

/** Everyone who works or worked at a school. `profileId` is their account; null once they delete it. */
export const schoolStaff = pgTable(
  "school_staff",
  {
    id: text("id").primaryKey(),
    schoolId: schoolId(),
    profileId: text("profile_id"),
    name: text("name").notNull(),
    admin: boolean("admin").notNull().default(false),
    joinedAt: now("joined_at"),
    /** Set when they leave: their access ends at once. */
    leftAt: at("left_at"),
  },
  (t) => [unique("school_staff_in_school").on(t.schoolId, t.id), uniqueIndex("school_staff_person").on(t.schoolId, t.profileId), index("school_staff_profile_idx").on(t.profileId)],
);

/** JSS2 A, SS1 Science: one group of students with one class teacher. */
export const schoolClasses = pgTable(
  "school_classes",
  {
    id: text("id").primaryKey(),
    schoolId: schoolId(),
    /** A class id of the school's country, e.g. "SS2". */
    level: text("level").notNull(),
    /** "A", "Science", or empty when there is only one. */
    arm: text("arm").notNull().default(""),
    classTeacherId: text("class_teacher_id"),
    createdAt: now("created_at"),
  },
  (t) => [
    unique("school_classes_in_school").on(t.schoolId, t.id),
    uniqueIndex("school_classes_name").on(t.schoolId, t.level, sql`lower(${t.arm})`),
    foreignKey({ name: "school_classes_teacher_fk", columns: [t.schoolId, t.classTeacherId], foreignColumns: [schoolStaff.schoolId, schoolStaff.id] }),
  ],
);

/** Who teaches what to whom: one row per subject per class. */
export const schoolTeaching = pgTable(
  "school_teaching",
  {
    id: text("id").primaryKey(),
    schoolId: schoolId(),
    classId: text("class_id").notNull(),
    /** A key from the school's own subject list. */
    subjectKey: text("subject_key").notNull(),
    /** Null while nobody teaches it. */
    staffId: text("staff_id"),
    /** The class of lib/domain/classes that holds its tests. Null when Mindspark has no lessons for the subject. */
    roomId: text("room_id").unique(),
    createdAt: now("created_at"),
  },
  (t) => [
    uniqueIndex("school_teaching_once").on(t.classId, t.subjectKey),
    index("school_teaching_staff_idx").on(t.staffId),
    foreignKey({ name: "school_teaching_class_fk", columns: [t.schoolId, t.classId], foreignColumns: [schoolClasses.schoolId, schoolClasses.id] }).onDelete("cascade"),
    foreignKey({ name: "school_teaching_staff_fk", columns: [t.schoolId, t.staffId], foreignColumns: [schoolStaff.schoolId, schoolStaff.id] }),
  ],
);

/** The class list. A student is on it before they have an account, and the school keeps the row after they leave. */
export const schoolStudents = pgTable(
  "school_students",
  {
    id: text("id").primaryKey(),
    schoolId: schoolId(),
    /** Null once they have left. */
    classId: text("class_id"),
    name: text("name").notNull(),
    admissionNo: text("admission_no"),
    /** Their account, once there is one; null again if they delete it. */
    profileId: text("profile_id"),
    /** The school made the account, so it may reset its password. */
    madeBySchool: boolean("made_by_school").notNull().default(false),
    /** When the student agreed to what staff can see. Nobody at the school sees anything of theirs before this. */
    agreedAt: at("agreed_at"),
    leftAt: at("left_at"),
    createdAt: now("created_at"),
  },
  (t) => [
    unique("school_students_in_school").on(t.schoolId, t.id),
    uniqueIndex("school_students_person").on(t.schoolId, t.profileId),
    uniqueIndex("school_students_admission").on(t.schoolId, sql`lower(${t.admissionNo})`),
    index("school_students_class_idx").on(t.classId),
    index("school_students_profile_idx").on(t.profileId),
    foreignKey({ name: "school_students_class_fk", columns: [t.schoolId, t.classId], foreignColumns: [schoolClasses.schoolId, schoolClasses.id] }),
  ],
);

/** One-use codes: joining the staff, linking a student's account, linking a parent. Only a hash of the code is kept. */
export const inviteCodes = pgTable(
  "invite_codes",
  {
    id: text("id").primaryKey(),
    /** "staff", "student" or "guardian". */
    kind: text("kind").notNull(),
    codeHash: text("code_hash").notNull().unique(),
    schoolId: text("school_id").references(() => schools.id, { onDelete: "cascade" }),
    /** A guardian code's child (their profile id). */
    childId: text("child_id"),
    /** What the code gives: InviteGrant. */
    grant: jsonb("grant").notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: now("created_at"),
    expiresAt: at("expires_at").notNull(),
    usedAt: at("used_at"),
  },
  (t) => [index("invite_codes_school_idx").on(t.schoolId, t.kind), index("invite_codes_child_idx").on(t.childId), index("invite_codes_expires_idx").on(t.expiresAt)],
);

/** An adult and a child of theirs. */
export const guardians = pgTable(
  "guardians",
  {
    adultId: text("adult_id").notNull(),
    childId: text("child_id").notNull(),
    /** "child", "school" or "made": how they were linked. */
    via: text("via").notNull(),
    /** What a university student shares. Null for a secondary student, whose parent sees what the design says. */
    shares: jsonb("shares"),
    /** When this adult agreed to the privacy notice on the child's behalf, and to which version. */
    consent: jsonb("consent"),
    linkedAt: now("linked_at"),
  },
  (t) => [primaryKey({ columns: [t.adultId, t.childId] }), index("guardians_child_idx").on(t.childId)],
);

/** Sensitive things done to an account or at a school: who, what, about whom, when. Added to, never changed. */
export const accessLog = pgTable(
  "access_log",
  {
    id: text("id").primaryKey(),
    schoolId: text("school_id").references(() => schools.id, { onDelete: "cascade" }),
    /** The profile id it was done to, when it was done to someone. */
    aboutId: text("about_id"),
    actorId: text("actor_id").notNull(),
    /** Their name then, so the record still reads after they leave. */
    actorName: text("actor_name").notNull(),
    action: text("action").notNull(),
    /** In plain words, for the person reading: "Reset the password of Ada Obi". */
    said: text("said").notNull(),
    at: now("at"),
    /** When the person it was done to was shown it. */
    seenAt: at("seen_at"),
  },
  (t) => [index("access_log_school_idx").on(t.schoolId, t.at), index("access_log_about_idx").on(t.aboutId, t.at)],
);
