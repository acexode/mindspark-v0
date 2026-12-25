import { lockoutKey } from "@/lib/domain/auth/lockout";
import { signInAttemptKey } from "@/lib/domain/auth/rate-limit";
import { emailError, isAdultRole, normaliseEmail, normaliseUsername, signInKindOf, type SignInKind } from "@/lib/domain/auth/validation";
import { byMode } from "@/lib/server/db/by-mode";
import type { ProfileEraser } from "@/lib/server/erasure/types";
import { clearProfileCookie, readProfileCookie, renewProfileCookieIfDue, setProfileCookie } from "./cookies";
import { allowSignInAttempt, forgetSignInAttempts } from "./attempt-store";
import { maybeSweepAuthRecords } from "./cleanup";
import { createDbAuthBackend } from "./db-backend";
import { createFileAuthBackend } from "./file-backend";
import { clearFailedSignIns, lockedOut, recordFailedSignIn } from "./lockout-store";
import { requestIp } from "./request-context";
import type { AccountSummary, ManagedAccount, NewAccount, SignInOutcome, SignUpOutcome } from "./types";

export type { AccountSummary, SignInOutcome, SignUpOutcome } from "./types";

/**
 * Who is using Mindspark on this browser. The one door to sign-in for the whole app: the profile store asks
 * `currentProfileId()`, the auth actions call `signUp`/`signIn`/`signOut`, and nothing else knows whether Better Auth
 * (`MINDSPARK_STORE=db`) or the local accounts file (`file`, the default) is behind it.
 *
 * A browser is one of three things:
 * - signed in: its profile is the account's profile;
 * - a guest: the profile cookie holds a profile id nobody has an account for;
 * - new: nothing yet. The first saved change makes it a guest (`ensureProfileId`).
 *
 * Signed in, it is a student's or an adult's. An adult has no student profile, so as far as every student page, route and
 * action can tell there is nobody here: reads find no profile and writes are refused. Adults' own pages ask
 * lib/server/adults/access.ts, lib/server/schools/access.ts and lib/server/classes/access.ts.
 */
const backend = byMode({ file: createFileAuthBackend, db: createDbAuthBackend });

export async function currentAccount(): Promise<AccountSummary | null> {
  return backend().signedInAccount();
}

/** The student profile this browser works on, or null (an adult has none). Safe in Server Components (sets no cookie). */
export async function currentProfileId(): Promise<string | null> {
  const account = await currentAccount();
  if (account) return isAdultRole(account.role) ? null : account.profileId;
  const guestId = await readProfileCookie();
  if (!guestId) return null;
  // A profile id that belongs to an account is not a guest's: knowing (or copying) the id is not enough to use it.
  return (await backend().accountForProfile(guestId)) ? null : guestId;
}

/**
 * The current profile id, starting a guest profile if there is none. Server Actions and Route Handlers only. Every
 * saved change comes through here (the profile store's writes), so this is also where an active student's session is
 * kept alive: renewed to full length once past half its life.
 */
export async function ensureProfileId(): Promise<string> {
  const existing = await currentProfileId();
  if (existing) {
    await keepSessionAlive();
    return existing;
  }
  if (await currentAccount()) throw new Error("An adult's account has no student profile to change.");
  const id = crypto.randomUUID();
  await setProfileCookie(id);
  return id;
}

/** Renews the signed-in session (or a guest's cookie) at half-life. Never throws: a failed renewal must not stop a save. */
async function keepSessionAlive(): Promise<void> {
  try {
    if (await currentAccount()) await backend().renewSession();
    else await renewProfileCookieIfDue();
  } catch (error) {
    console.error("[auth] renewing the session failed:", error instanceof Error ? error.message : String(error));
  }
}

/** This browser's guest profile, if it has one that no account owns: sign-up adopts it. */
export async function guestProfileId(): Promise<string | null> {
  if (await currentAccount()) return null;
  return currentProfileId();
}

export function accountForProfile(profileId: string): Promise<AccountSummary | null> {
  return backend().accountForProfile(profileId);
}

/** The accounts of many profiles in one go, for a school's list. Ids with no account are left out. */
export function accountsForProfiles(profileIds: readonly string[]): Promise<Map<string, AccountSummary>> {
  return backend().accountsForProfiles(profileIds);
}

export function isTaken(kind: SignInKind, identifier: string): Promise<boolean> {
  return backend().isTaken(kind, identifier);
}

/** Creates the account (input already validated) and signs this browser in to it. */
export async function signUp(account: NewAccount): Promise<SignUpOutcome> {
  await maybeSweepAuthRecords();
  return backend().signUp(account);
}

/**
 * Signs in with a username or an email (an @ decides which). Wrong passwords count towards the lockout for that name
 * whether or not it exists, and every refusal looks the same to the caller except "locked" and "rate-limited".
 * Limits, narrowest first: 10 attempts a minute per address + name (any outcome), 5 wrong passwords per name in 10
 * minutes from anywhere (lockout), and in database mode a per-address ceiling loose enough for a class (RATE_LIMITS).
 */
export async function signIn(identifier: string, password: string): Promise<SignInOutcome> {
  const kind = signInKindOf(identifier);
  const name = kind === "email" ? normaliseEmail(identifier) : normaliseUsername(identifier);
  const key = lockoutKey(kind, name);
  await maybeSweepAuthRecords();
  // One address trying one name too often is slowed here; the per-address ceiling (db mode) is loose for classes.
  if (!(await allowSignInAttempt(signInAttemptKey(await requestIp(), key)))) return { ok: false, reason: "rate-limited" };
  if (await lockedOut(key)) return { ok: false, reason: "locked" };

  // Placeholder addresses of username accounts are not a way in.
  const outcome = kind === "email" && emailError(name) ? ({ ok: false, reason: "mismatch" } as const) : await backend().signIn(kind, name, password);
  if (outcome.ok) {
    await clearFailedSignIns(key);
    return outcome;
  }
  if (outcome.reason === "mismatch") {
    await recordFailedSignIn(key);
    if (await lockedOut(key)) return { ok: false, reason: "locked" };
  }
  return outcome;
}

/** Makes an account for somebody else (a school's student, a parent's child). This browser stays signed in as it was. */
export function createAccountFor(account: ManagedAccount): Promise<{ ok: true } | { ok: false; reason: "taken" }> {
  return backend().createFor(account);
}

/**
 * Gives an account a password its owner must change at the next log-in, signs it out everywhere, and lifts any lockout,
 * since a reset is what follows one. Whether the person asking may do this is decided by the caller, which must also
 * record it (lib/server/schools/log.ts).
 */
export async function resetPassword(profileId: string, password: string): Promise<boolean> {
  const account = await backend().accountForProfile(profileId);
  if (!account || !(await backend().setPassword(profileId, password, { temporary: true }))) return false;
  await clearFailedSignIns(lockoutKey(account.kind, account.signInName));
  return true;
}

/** The signed-in person chooses their own password. Their other browsers are signed out; this one is not. */
export async function chooseOwnPassword(password: string): Promise<boolean> {
  const account = await currentAccount();
  return account ? backend().setPassword(account.profileId, password, { temporary: false }) : false;
}

/** Whether this is the password the signed-in person has now. Tries are limited, but a "no" is not a failed sign-in. */
export async function isPresentPassword(password: string): Promise<boolean | "rate-limited"> {
  const account = await currentAccount();
  if (!account) return false;
  if (!(await allowSignInAttempt(signInAttemptKey(await requestIp(), lockoutKey(account.kind, account.signInName))))) return "rate-limited";
  return backend().checkPassword(account.profileId, password);
}

/** Signs this browser out. The profile and the account stay, ready for the next log-in. */
export async function signOut(): Promise<void> {
  await backend().signOut();
  await clearProfileCookie();
}

export type PasswordCheck = "ok" | "mismatch" | "locked" | "rate-limited";

/**
 * Re-checks the signed-in student's password before something that cannot be undone (deleting the account). It counts
 * towards the same limits as signing in, so it cannot be used to guess a password faster.
 */
export async function confirmPassword(password: string): Promise<PasswordCheck> {
  const account = await currentAccount();
  if (!account) return "mismatch";
  const key = lockoutKey(account.kind, account.signInName);
  if (!(await allowSignInAttempt(signInAttemptKey(await requestIp(), key)))) return "rate-limited";
  if (await lockedOut(key)) return "locked";
  if (await backend().checkPassword(account.profileId, password)) {
    await clearFailedSignIns(key);
    return "ok";
  }
  await recordFailedSignIn(key);
  return (await lockedOut(key)) ? "locked" : "mismatch";
}

/**
 * Sign-in's part in deleting a student (lib/server/erasure): the account, its password hash and every session, and the
 * lockout and rate-limit counts kept under its name. Run last, so a deletion that fails part-way leaves a way back in.
 */
export const accountEraser: ProfileEraser = {
  name: "account",
  holdsWhat: "the sign-in account: name, username or email, password hash, signed-in sessions, failed-sign-in counts",
  tables: ["auth_users", "auth_accounts", "auth_sessions", "auth_verifications", "auth_lockouts", "auth_rate_limits"],
  erase: async (profileId) => {
    const account = await backend().accountForProfile(profileId);
    if (account) {
      const key = lockoutKey(account.kind, account.signInName);
      await clearFailedSignIns(key);
      await forgetSignInAttempts(key);
    }
    await backend().deleteAccount(profileId);
  },
  holds: async (profileId) => (await backend().accountForProfile(profileId)) !== null,
};
