import { eq, or } from "drizzle-orm";
import type { Account } from "@/lib/server/accounts/account-repo";
import type { Db } from "@/lib/server/db/client";
import { authAccounts, authUsers } from "@/lib/server/db/schema";
import { NO_EMAIL_DOMAIN } from "./better-auth";

/**
 * Brings a local account (`.dev-data/accounts.json`) into Better Auth's tables for `npm run db:import-dev`.
 *
 * The scrypt hash is copied as it is: Better Auth here uses the same hashing functions (lib/server/auth/password.ts),
 * so the student logs in with the same password and nothing needs rehashing. A username account gets the placeholder
 * email Better Auth requires. Skipped (false) when the email, username or profile already has a user.
 */
export async function importLocalAccount(db: Db, account: Account, options: { dryRun?: boolean } = {}): Promise<boolean> {
  const clashes = [eq(authUsers.profileId, account.profileId)];
  if (account.email) clashes.push(eq(authUsers.email, account.email));
  if (account.username) clashes.push(eq(authUsers.username, account.username));
  const [existing] = await db.select({ id: authUsers.id }).from(authUsers).where(or(...clashes)).limit(1);
  if (existing) return false;
  if (options.dryRun) return true;

  const userId = crypto.randomUUID();
  const createdAt = new Date(account.createdAt);
  await db.transaction(async (tx) => {
    await tx.insert(authUsers).values({
      id: userId,
      name: account.name,
      email: account.email ?? `u-${userId}@${NO_EMAIL_DOMAIN}`,
      emailVerified: false,
      username: account.username ?? null,
      displayUsername: account.username ?? null,
      profileId: account.profileId,
      role: account.role ?? "student",
      temporaryPassword: account.temporaryPassword ?? false,
      createdAt,
      updatedAt: createdAt,
    });
    await tx.insert(authAccounts).values({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: account.passwordHash,
      createdAt,
      updatedAt: createdAt,
    });
  });
  return true;
}

/** For the import's checks and tests: the imported sign-in name and hash for a profile. */
export async function importedAccountFor(db: Db, profileId: string) {
  const [row] = await db
    .select({ name: authUsers.name, email: authUsers.email, username: authUsers.username, createdAt: authUsers.createdAt, password: authAccounts.password })
    .from(authUsers)
    .innerJoin(authAccounts, eq(authAccounts.userId, authUsers.id))
    .where(eq(authUsers.profileId, profileId))
    .limit(1);
  return row ?? null;
}
