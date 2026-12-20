import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import type { Db } from "@/lib/server/db/client";
import { accounts } from "@/lib/server/db/schema";

export interface Account {
  /** The profile store's session id: what the session cookie holds once this account is logged in. */
  profileId: string;
  name: string;
  email: string;
  /** `salt:hash`, both hex. */
  passwordHash: string;
  createdAt: string;
}

/** Raw account persistence. Emails arrive already normalised (lowercase, trimmed) from the store. */
export interface AccountRepo {
  findByEmail(email: string): Promise<Account | null>;
  findByProfileId(profileId: string): Promise<Account | null>;
  /** False when the email already has an account. */
  insert(account: Account): Promise<boolean>;
  list(): Promise<Account[]>;
}

type AccountFile = Record<string, Account>;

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

  return {
    findByEmail: async (email) => readAll()[email] ?? null,
    findByProfileId: async (profileId) => Object.values(readAll()).find((a) => a.profileId === profileId) ?? null,
    insert: async (account) => {
      const store = readAll();
      if (store[account.email]) return false;
      store[account.email] = account;
      writeAll(store);
      return true;
    },
    list: async () => Object.values(readAll()),
  };
}

type AccountRow = typeof accounts.$inferSelect;

const toAccount = (row: AccountRow): Account => ({
  profileId: row.profileId,
  name: row.name,
  email: row.email ?? "",
  passwordHash: row.passwordHash,
  createdAt: new Date(row.createdAt).toISOString(),
});

export function createDbAccountRepo(getDb: () => Promise<Db>): AccountRepo {
  return {
    findByEmail: async (email) => {
      const [row] = await (await getDb()).select().from(accounts).where(eq(accounts.email, email));
      return row ? toAccount(row) : null;
    },
    findByProfileId: async (profileId) => {
      const [row] = await (await getDb()).select().from(accounts).where(eq(accounts.profileId, profileId)).limit(1);
      return row ? toAccount(row) : null;
    },
    insert: async (account) => {
      const inserted = await (await getDb())
        .insert(accounts)
        .values({
          id: crypto.randomUUID(),
          profileId: account.profileId,
          name: account.name,
          email: account.email,
          passwordHash: account.passwordHash,
          createdAt: account.createdAt,
        })
        .onConflictDoNothing()
        .returning({ id: accounts.id });
      return inserted.length > 0;
    },
    list: async () => (await (await getDb()).select().from(accounts)).map(toAccount),
  };
}
