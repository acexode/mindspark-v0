import type { AccountRole, SignInKind } from "@/lib/domain/auth/validation";

/** What the rest of the app may know about a signed-in person. Never the password, the session token or the user id. */
export interface AccountSummary {
  profileId: string;
  name: string;
  kind: SignInKind;
  /** The name they log in with: a username, or an email. */
  signInName: string;
  /** An adult has no student profile: see `currentProfileId`. */
  role: AccountRole;
  /** Someone else chose this password (a school's slip, a reset): it must be changed before anything else. */
  temporaryPassword: boolean;
  createdAt: string;
}

export interface NewAccount {
  kind: SignInKind;
  /** Normalised username or email. */
  identifier: string;
  name: string;
  password: string;
  profileId: string;
  /** Fixed at sign-up. Left out means a student. */
  role?: AccountRole;
}

export type SignUpOutcome = { ok: true } | { ok: false; reason: "taken" | "rate-limited" | "refused" };

export type SignInOutcome =
  | { ok: true; profileId: string }
  | { ok: false; reason: "mismatch" | "locked" | "rate-limited" | "refused" };

/** An account made by somebody else, whose password its owner must change at the first log-in. */
export interface ManagedAccount extends NewAccount {
  /** False only when the owner was there and chose the password too (a parent and child together). */
  temporary?: boolean;
}

/**
 * One storage's way of signing people in. index.ts adds what both share (the guest cookie, the lockout); a backend
 * only checks passwords and keeps sessions. Credentials arrive already validated and normalised.
 */
export interface AuthBackend {
  /** The account signed in on this browser, if any. */
  signedInAccount(): Promise<AccountSummary | null>;
  accountForProfile(profileId: string): Promise<AccountSummary | null>;
  /** The same for many at once, by profile id: a school's whole list. Ids with no account are left out. */
  accountsForProfiles(profileIds: readonly string[]): Promise<Map<string, AccountSummary>>;
  isTaken(kind: SignInKind, identifier: string): Promise<boolean>;
  /** Creates the account and signs this browser in to it. */
  signUp(account: NewAccount): Promise<SignUpOutcome>;
  /** Checks the password and, if it matches, signs this browser in. "mismatch" covers a missing account too. */
  signIn(kind: SignInKind, identifier: string, password: string): Promise<SignInOutcome>;
  signOut(): Promise<void>;
  /** Creates an account for somebody else, with a temporary password. This browser stays signed in as who it was. */
  createFor(account: ManagedAccount): Promise<{ ok: true } | { ok: false; reason: "taken" }>;
  /**
   * Replaces a password. `temporary`: chosen by somebody else, so every session ends and it must be changed at the next
   * log-in. Otherwise it is the person's own choice, and only their other browsers are signed out. False: no account.
   */
  setPassword(profileId: string, password: string, options: { temporary: boolean }): Promise<boolean>;
  /** Checks the password of the account that owns this profile, without signing anyone in. False when there is none. */
  checkPassword(profileId: string, password: string): Promise<boolean>;
  /** Deletes the account for this profile and every session and credential it has. Nothing else. Idempotent. */
  deleteAccount(profileId: string): Promise<void>;
  /**
   * Sliding session: if this browser's signed-in session is past half its life, extend it to full length and re-send
   * its cookie. Only where cookies can be set (Server Actions, Route Handlers). True when it renewed.
   */
  renewSession(): Promise<boolean>;
}
