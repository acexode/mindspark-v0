import { bigint, boolean, index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Sign-in tables, owned by Better Auth (lib/server/auth/better-auth.ts) through its Drizzle adapter. The property
 * names are Better Auth's field names, so they must not be renamed; the SQL names follow our snake_case.
 *
 * - `auth_users`: one row per person who can sign in. `profile_id` points at `profiles.id`, the id every other store
 *   uses, so nothing outside lib/server/auth needs to know about users. Secondary students have a `username` and a
 *   placeholder email that is never shown or mailed (`…@no-email.mindspark.invalid`; Better Auth requires an email).
 * - `auth_accounts`: the password (provider `credential`). Hashes are scrypt `scrypt:N:r:p:salt:hash` (older rows
 *   `salt:hash`, re-hashed on the next good sign-in), the same format the local accounts file uses, so imported
 *   accounts keep their passwords.
 * - `auth_sessions`: one row per signed-in browser. The cookie holds a signed token; the row is the authority.
 * - `auth_rate_limits`: Better Auth's per-IP request counters, in the database so every server instance shares them.
 * - `auth_lockouts`: ours. Failed sign-ins per username or email, for the lockout (lib/server/auth/lockout.ts).
 */
const at = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const authUsers = pgTable(
  "auth_users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    username: text("username").unique(),
    displayUsername: text("display_username"),
    profileId: text("profile_id").notNull().unique(),
    /** "student", "teacher" or "adult" (lib/domain/auth/validation.ts), set by the server at sign-up, never by a request. */
    role: text("role").notNull().default("student"),
    /** Somebody else chose the password: it must be changed at the next log-in. */
    temporaryPassword: boolean("temporary_password").notNull().default(false),
    createdAt: at("created_at").notNull().defaultNow(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
);

export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: at("access_token_expires_at"),
    refreshTokenExpiresAt: at("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: at("created_at").notNull().defaultNow(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [index("auth_accounts_user_idx").on(t.userId)],
);

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    expiresAt: at("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: at("created_at").notNull().defaultNow(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [index("auth_sessions_user_idx").on(t.userId), index("auth_sessions_expires_idx").on(t.expiresAt)],
);

export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: at("expires_at").notNull(),
    createdAt: at("created_at").notNull().defaultNow(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [index("auth_verifications_identifier_idx").on(t.identifier)],
);

export const authRateLimits = pgTable("auth_rate_limits", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/** Failed sign-ins per normalised username or email. Kept even for names nobody has, so it reveals nothing. */
export const authLockouts = pgTable("auth_lockouts", {
  key: text("key").primaryKey(),
  failures: integer("failures").notNull(),
  firstFailureAt: at("first_failure_at").notNull(),
  lockedUntil: at("locked_until"),
});
