import { bigint, index, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { authAccounts, authLockouts, authRateLimits, authSessions, authUsers, authVerifications } from "./auth-schema";
import { accessLog, guardians, inviteCodes, schoolClasses, schools, schoolStaff, schoolStudents, schoolTeaching } from "./school-schema";
import { schoolNoticeReads, schoolNotices, schoolRegisters, schoolReportCards, schoolResultSheets, schoolScores } from "./school-records-schema";

export * from "./auth-schema";
export * from "./school-schema";
export * from "./school-records-schema";

/**
 * One Postgres schema for every run mode: Neon when hosted, PGlite (Postgres in WebAssembly, one folder) on a
 * school hub or a desktop. Documents that the app still treats as one value (a profile, a mock session, a
 * material) are jsonb with their ids and timestamps pulled out as indexed columns; they can be normalised
 * later without touching a page, because every store sits behind its own interface.
 *
 * Change this file, then run `npm run db:generate` and check the new migration in.
 */
const createdAt = () => timestamp("created_at", { withTimezone: true, mode: "string" }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow();

/** A student's whole profile. `id` is what the session cookie holds today (the "profile id" everywhere else). */
export const profiles = pgTable(
  "profiles",
  {
    id: text("id").primaryKey(),
    data: jsonb("data").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("profiles_updated_at_idx").on(t.updatedAt)],
);

/** Timed exam sessions (UTME, SSCE). `store` is the mock store's name, e.g. "utme-mocks". */
export const mockSessions = pgTable(
  "mock_sessions",
  {
    profileId: text("profile_id").notNull(),
    store: text("store").notNull(),
    id: text("id").notNull(),
    data: jsonb("data").notNull(),
    deadline: timestamp("deadline", { withTimezone: true, mode: "string" }).notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }),
    /** When the session was last saved; the store lists newest first, like the file store. */
    savedAt: timestamp("saved_at", { withTimezone: true, mode: "string" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.store, t.id] }), index("mock_sessions_saved_idx").on(t.profileId, t.store, t.savedAt)],
);

/** A student's own study materials (Study lab), with what was generated from them. */
export const materials = pgTable(
  "materials",
  {
    profileId: text("profile_id").notNull(),
    id: text("id").notNull(),
    data: jsonb("data").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.id] }), index("materials_created_idx").on(t.profileId, t.createdAt)],
);

/** Viva and interview practice sessions: the student's document outline, the questions asked, the answers and the report. */
export const vivaSessions = pgTable(
  "viva_sessions",
  {
    profileId: text("profile_id").notNull(),
    id: text("id").notNull(),
    data: jsonb("data").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.id] }), index("viva_sessions_created_idx").on(t.profileId, t.createdAt)],
);

/** Drawing boards: `data` is the whole board (strokes, exact geometry, graphs), capped at 600 KB by the app. */
export const boards = pgTable(
  "boards",
  {
    profileId: text("profile_id").notNull(),
    id: text("id").notNull(),
    data: jsonb("data").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.id] })],
);

/**
 * Live Arena rooms: one row per room while it lasts (a day at most). `data` is the whole room, changed only under the
 * row's lock; `version` goes up with every change, so another server can tell that its copy is old.
 */
export const arenaRooms = pgTable(
  "arena_rooms",
  {
    code: text("code").primaryKey(),
    data: jsonb("data").notNull(),
    version: integer("version").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("arena_rooms_expires_idx").on(t.expiresAt)],
);

/**
 * Adults (lib/domain/adults): their name and country, and the notice they agreed to. The table is called `teachers`
 * because teachers were the first of them. The sign-in itself is in `auth_users`.
 */
export const teachers = pgTable("teachers", {
  profileId: text("profile_id").primaryKey(),
  data: jsonb("data").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Classes that sit tests (lib/domain/classes): a teacher's own, or one subject of a school's class. Deleting one takes its members, tests and attempts with it. */
export const classes = pgTable(
  "classes",
  {
    id: text("id").primaryKey(),
    teacherId: text("teacher_id").notNull(),
    code: text("code").notNull().unique(),
    data: jsonb("data").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull(),
  },
  (t) => [index("classes_teacher_idx").on(t.teacherId)],
);

const classId = () =>
  text("class_id")
    .notNull()
    .references(() => classes.id, { onDelete: "cascade" });

/** Who is in a class, under the name they chose to join with. `memberId` is what the teacher's browser sees. */
export const classMembers = pgTable(
  "class_members",
  {
    classId: classId(),
    profileId: text("profile_id").notNull(),
    memberId: text("member_id").notNull().unique(),
    name: text("name").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true, mode: "string" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.classId, t.profileId] }), index("class_members_profile_idx").on(t.profileId)],
);

export const classTests = pgTable(
  "class_tests",
  {
    id: text("id").primaryKey(),
    classId: classId(),
    data: jsonb("data").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull(),
  },
  (t) => [index("class_tests_class_idx").on(t.classId)],
);

/** One student's one attempt at a class test. Changed only under the row's lock. */
export const classAttempts = pgTable(
  "class_attempts",
  {
    testId: text("test_id")
      .notNull()
      .references(() => classTests.id, { onDelete: "cascade" }),
    profileId: text("profile_id").notNull(),
    data: jsonb("data").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "string" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.testId, t.profileId] }), index("class_attempts_profile_idx").on(t.profileId)],
);

/** A student's own online-tutor key. Plain text, as in the file store; encrypt before hosting (see the design doc). */
export const tutorKeys = pgTable("tutor_keys", {
  profileId: text("profile_id").primaryKey(),
  key: text("key").notNull(),
  updatedAt: updatedAt(),
});

/**
 * The append-only learning evidence log. `payload` is deliberately generic: the event types are defined in the
 * domain layer, not here. `deviceId` and `seq` are for hub and desktop sync (a merge is a union of events).
 */
export const evidenceEvents = pgTable(
  "evidence_events",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id").notNull(),
    at: timestamp("at", { withTimezone: true, mode: "string" }).notNull(),
    kind: text("kind").notNull(),
    payload: jsonb("payload").notNull(),
    deviceId: text("device_id"),
    seq: bigint("seq", { mode: "number" }),
    recordedAt: timestamp("recorded_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
  },
  (t) => [index("evidence_profile_at_idx").on(t.profileId, t.at), index("evidence_kind_idx").on(t.profileId, t.kind)],
);

/**
 * Online model use on the operator's key: one row per Lagos day, profile and feature, added to on every call.
 * Counts and an estimated cost only; never a prompt or a reply. Calls on a student's own key are not recorded.
 */
export const aiUsage = pgTable(
  "ai_usage",
  {
    day: text("day").notNull(),
    profileId: text("profile_id").notNull(),
    feature: text("feature").notNull(),
    calls: integer("calls").notNull().default(0),
    inputTokens: bigint("input_tokens", { mode: "number" }).notNull().default(0),
    outputTokens: bigint("output_tokens", { mode: "number" }).notNull().default(0),
    /** Estimated cost in millionths of a US dollar, from the price table in lib/domain/ai-usage/prices.ts. */
    costMicros: bigint("cost_micros", { mode: "number" }).notNull().default(0),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.day, t.profileId, t.feature] }), index("ai_usage_day_idx").on(t.day)],
);

/**
 * Model replies that are the same for every student (the prompt holds no student's words, memory or history),
 * keyed by a hash of the whole prompt, so a content or prompt change is a new key.
 */
export const aiReplyCache = pgTable(
  "ai_reply_cache",
  {
    key: text("key").primaryKey(),
    feature: text("feature").notNull(),
    promptVersion: text("prompt_version").notNull(),
    source: text("source").notNull(),
    reply: text("reply").notNull(),
    hits: integer("hits").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("ai_reply_cache_created_idx").on(t.createdAt)],
);

export const schema = {
  profiles,
  authUsers,
  authSessions,
  authAccounts,
  authVerifications,
  authRateLimits,
  authLockouts,
  mockSessions,
  materials,
  vivaSessions,
  boards,
  arenaRooms,
  teachers,
  classes,
  classMembers,
  classTests,
  classAttempts,
  schools,
  schoolStaff,
  schoolClasses,
  schoolTeaching,
  schoolStudents,
  inviteCodes,
  guardians,
  accessLog,
  schoolResultSheets,
  schoolScores,
  schoolReportCards,
  schoolRegisters,
  schoolNotices,
  schoolNoticeReads,
  tutorKeys,
  evidenceEvents,
  aiUsage,
  aiReplyCache,
};
export type Schema = typeof schema;
