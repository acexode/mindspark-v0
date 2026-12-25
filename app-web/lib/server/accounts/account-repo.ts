import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * A local account in `.dev-data/accounts.json` (file mode). University students have an email, secondary students a
 * username; each points at a profile. In database mode Better Auth keeps accounts instead (lib/server/auth), and
 * `npm run db:import-dev` copies these across with their hashes.
 */
export interface Account {
  /** The profile id: what the session cookie holds once this account is logged in. */
  profileId: string;
  name: string;
  /** Normalised (trimmed, lowercase). Absent for username accounts. */
  email?: string;
  /** Normalised (trimmed, lowercase). Absent for email accounts. */
  username?: string;
  /** Absent for a student. */
  role?: "teacher" | "adult";
  /** Somebody else chose the password: it must be changed at the next log-in. */
  temporaryPassword?: true;
  /** scrypt, `scrypt:N:r:p:salt:hash` (or the older `salt:hash`); see lib/server/auth/password.ts. */
  passwordHash: string;
  createdAt: string;
}

export interface AccountRepo {
  findByEmail(email: string): Promise<Account | null>;
  findByUsername(username: string): Promise<Account | null>;
  findByProfileId(profileId: string): Promise<Account | null>;
  /** False when the email or username already has an account. */
  insert(account: Account): Promise<boolean>;
  /** Replaces the password hash of the account for this profile (re-hashing at a higher cost). */
  setPasswordHash(profileId: string, passwordHash: string): Promise<void>;
  /** A new password, and whether its owner must change it. False when there is no such account. */
  setPassword(profileId: string, passwordHash: string, temporary: boolean): Promise<boolean>;
  /** Deletes the account for this profile, if there is one (deleting a student). */
  remove(profileId: string): Promise<void>;
  list(): Promise<Account[]>;
}

/**
 * Keyed by email, as the file always was; username accounts are keyed `username:<name>`, which can never collide
 * with an email because a username has no @.
 */
type AccountFile = Record<string, Account>;

const keyFor = (account: Account) => account.email ?? `username:${account.username}`;

export function createFileAccountRepo(dataDir: () => string): AccountRepo {
  const file = () => path.join(dataDir(), "accounts.json");
  const readAll = (): AccountFile => {
    if (!existsSync(file())) return {};
    try {
      return JSON.parse(readFileSync(file(), "utf-8")) as AccountFile;
    } catch {
      return {};
    }
  };
  const writeAll = (store: AccountFile) => {
    mkdirSync(dataDir(), { recursive: true });
    writeFileSync(file(), `${JSON.stringify(store, null, 2)}\n`, { mode: 0o600 });
  };
  const find = (match: (a: Account) => boolean) => Object.values(readAll()).find(match) ?? null;

  return {
    findByEmail: async (email) => find((a) => a.email === email),
    findByUsername: async (username) => find((a) => a.username === username),
    findByProfileId: async (profileId) => find((a) => a.profileId === profileId),
    insert: async (account) => {
      if (!account.email && !account.username) throw new Error("An account needs an email or a username.");
      const store = readAll();
      const clash = Object.values(store).some(
        (a) => (account.email && a.email === account.email) || (account.username && a.username === account.username),
      );
      if (clash || store[keyFor(account)]) return false;
      store[keyFor(account)] = account;
      writeAll(store);
      return true;
    },
    setPasswordHash: async (profileId, passwordHash) => {
      const store = readAll();
      const key = Object.keys(store).find((k) => store[k]?.profileId === profileId);
      if (!key || !store[key]) return;
      store[key] = { ...store[key], passwordHash };
      writeAll(store);
    },
    setPassword: async (profileId, passwordHash, temporary) => {
      const store = readAll();
      const key = Object.keys(store).find((k) => store[k]?.profileId === profileId);
      const account = key ? store[key] : undefined;
      if (!key || !account) return false;
      const next = { ...account, passwordHash };
      if (temporary) next.temporaryPassword = true;
      else delete next.temporaryPassword;
      store[key] = next;
      writeAll(store);
      return true;
    },
    remove: async (profileId) => {
      const store = readAll();
      const keys = Object.keys(store).filter((k) => store[k]?.profileId === profileId);
      if (keys.length === 0) return;
      for (const key of keys) delete store[key];
      writeAll(store);
    },
    list: async () => Object.values(readAll()),
  };
}
