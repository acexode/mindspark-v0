import { AsyncLocalStorage } from "node:async_hooks";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins/username";
import type { AccountRole } from "@/lib/domain/auth/validation";
import { MAX_PASSWORD_LENGTH, MAX_USERNAME_LENGTH, MIN_PASSWORD_LENGTH, MIN_USERNAME_LENGTH } from "@/lib/domain/auth/validation";
import type { Db } from "@/lib/server/db/client";
import { authAccounts, authRateLimits, authSessions, authUsers, authVerifications } from "@/lib/server/db/schema";
import { hashPassword, verifyPassword } from "./password";

/**
 * Better Auth, configured for Mindspark (database mode only). Nothing outside lib/server/auth imports this file.
 *
 * Its HTTP handler is not mounted as a public route. Our server actions call it in-process (db-backend.ts) with the
 * browser's address, Origin and cookies, so Better Auth's rate limiter and origin check run on every sign-up, sign-in
 * and sign-out, and there is no public endpoint that could create a user pointing at someone else's profile.
 */

/**
 * Ceilings per client address, per minute. Loose on purpose: a whole class of 60 behind one school router must be able
 * to sign up or sign in within a minute, with room for typos. One account is protected by the narrower limits in
 * lib/server/auth/index.ts: 10 attempts a minute per address + name (attempt-store.ts) and the per-name lockout.
 */
export const RATE_LIMITS = {
  signIn: { window: 60, max: 150 },
  signUp: { window: 60, max: 90 },
} as const;

export const SESSION_DAYS = 30;
/** Sliding session: renewed to a full SESSION_DAYS when the student is active in its second half (db-backend.ts). */
export const SESSION_RENEW_AFTER_DAYS = SESSION_DAYS / 2;

/** Placeholder domain for students with no email. `.invalid` is reserved (RFC 2606): nothing is ever delivered there. */
export const NO_EMAIL_DOMAIN = "no-email.mindspark.invalid";

/**
 * Facts for the current call that must not come from the request body: the profile a new user points at, whether they
 * are a teacher, and the origin the browser should be on. Set by db-backend.ts around each call.
 */
export interface AuthCallContext {
  profileId?: string;
  role?: AccountRole;
  expectedOrigin: string | null;
}
// One per process, on globalThis: the Better Auth instance is shared the same way (instance.ts), and Next can load
// this module more than once (per bundle layer, and again on each dev reload); two copies would not see each other.
const contextKey = Symbol.for("mindspark.authCallContext");
type GlobalWithContext = typeof globalThis & { [contextKey]?: AsyncLocalStorage<AuthCallContext> };
export const authCallContext = ((globalThis as GlobalWithContext)[contextKey] ??= new AsyncLocalStorage<AuthCallContext>());

/** Internal base URL for in-process calls. Not a real host; cookies are copied onto the real response by hand. */
export const AUTH_BASE_URL = "http://mindspark.internal";
export const AUTH_BASE_PATH = "/api/auth";

export function createMindsparkAuth(db: Db, secret: string) {
  return betterAuth({
    appName: "Mindspark",
    baseURL: AUTH_BASE_URL,
    basePath: AUTH_BASE_PATH,
    secret,
    telemetry: { enabled: false },
    // Warnings name the reason a sign-in failed ("User not found"); keep logs to real errors.
    logger: { level: "error" },
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: authUsers, session: authSessions, account: authAccounts, verification: authVerifications, rateLimit: authRateLimits },
    }),
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      requireEmailVerification: false,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
      // Our scrypt format, so accounts imported from the local accounts file keep their passwords. Old-format hashes
      // are re-hashed after a good sign-in by db-backend.ts.
      password: { hash: (password) => hashPassword(password), verify: ({ hash, password }) => verifyPassword(password, hash) },
    },
    user: {
      additionalFields: {
        // Set only by the hook below, never from the request body.
        profileId: { type: "string", required: false, input: false },
        role: { type: "string", required: false, input: false },
        temporaryPassword: { type: "boolean", required: false, input: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * SESSION_DAYS,
      // Only renewSession() lets Better Auth refresh (reads pass disableRefresh), so the row and the cookie move together.
      updateAge: 60 * 60 * 24 * SESSION_RENEW_AFTER_DAYS,
    },
    plugins: [
      username({
        minUsernameLength: MIN_USERNAME_LENGTH,
        maxUsernameLength: MAX_USERNAME_LENGTH,
        usernameValidator: (value) => /^[a-z0-9._]+$/i.test(value),
      }),
    ],
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/*": RATE_LIMITS.signIn,
        "/sign-up/*": RATE_LIMITS.signUp,
      },
    },
    trustedOrigins: async () => {
      const expected = authCallContext.getStore()?.expectedOrigin;
      return expected ? [expected] : [];
    },
    advanced: {
      cookiePrefix: "mindspark",
      // On everywhere, including under test (Better Auth turns it off in test runs unless told otherwise).
      disableOriginCheck: false,
      disableCSRFCheck: false,
      useSecureCookies: (process.env.MINDSPARK_PUBLIC_URL ?? "").startsWith("https://"),
      ipAddress: { ipAddressHeaders: ["x-forwarded-for"] },
      database: { generateId: () => crypto.randomUUID() },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const { profileId, role = "student" } = authCallContext.getStore() ?? {};
            if (!profileId) throw new Error("A user must be created with a profile id (lib/server/auth).");
            return { data: { ...user, profileId, role } };
          },
        },
      },
    },
  });
}

export type MindsparkAuth = ReturnType<typeof createMindsparkAuth>;
