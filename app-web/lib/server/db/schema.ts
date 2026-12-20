import { sql } from "drizzle-orm";
import { bigint, check, index, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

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

/**
 * Sign-in identities. Today: email plus a scrypt hash, pointing at one profile. `username` is reserved for
 * secondary students (sign in with a username, recovery through a parent or school); it is unused until auth lands.
 */
export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id").notNull(),
    name: text("name").notNull(),
    email: text("email"),
    username: text("username"),
    passwordHash: text("password_hash").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("accounts_email_idx").on(t.email),
    uniqueIndex("accounts_username_idx").on(t.username),
    index("accounts_profile_id_idx").on(t.profileId),
    check("accounts_identifier_present", sql`${t.email} is not null or ${t.username} is not null`),
  ],
);

/** Placeholder for app-owned sessions (see docs/database-design.md). Nothing reads or writes it yet. */
export const authSessions = pgTable(
  "auth_sessions",
  {
    /** Store a hash of the session token here, never the token itself. */
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    profileId: text("profile_id").notNull(),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }).notNull(),
    userAgent: text("user_agent"),
  },
  (t) => [index("auth_sessions_account_idx").on(t.accountId), index("auth_sessions_expires_idx").on(t.expiresAt)],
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

export const schema = { profiles, accounts, authSessions, mockSessions, materials, tutorKeys, evidenceEvents };
export type Schema = typeof schema;
