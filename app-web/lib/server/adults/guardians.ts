import { and, asc, eq, sql } from "drizzle-orm";
import { MAX_GUARDIANS, type Guardian, type Shares } from "@/lib/domain/schools/types";
import { getDb, inTransaction } from "@/lib/server/db/client";
import { guardians } from "@/lib/server/db/schema";
import { toGuardian } from "@/lib/server/schools/rows";

/** Links between adults and their children. Who may make or end one is decided above this, and every change is recorded (log.ts). */
const link = (adultId: string, childId: string) => and(eq(guardians.adultId, adultId), eq(guardians.childId, childId));

export async function childrenOf(adultId: string): Promise<Guardian[]> {
  return (await (await getDb()).select().from(guardians).where(eq(guardians.adultId, adultId)).orderBy(asc(guardians.linkedAt))).map(toGuardian);
}

export async function guardiansOf(childId: string): Promise<Guardian[]> {
  return (await (await getDb()).select().from(guardians).where(eq(guardians.childId, childId)).orderBy(asc(guardians.linkedAt))).map(toGuardian);
}

export async function guardianLink(adultId: string, childId: string): Promise<Guardian | null> {
  const [row] = await (await getDb()).select().from(guardians).where(link(adultId, childId));
  return row ? toGuardian(row) : null;
}

/** "full" when the child already has as many as they can. Linking twice changes nothing. */
export function linkGuardian(input: Pick<Guardian, "adultId" | "childId" | "via" | "shares" | "consent">): Promise<"linked" | "already" | "full"> {
  return inTransaction(async () => {
    const db = await getDb();
    // One at a time for each child, so two adults taking the last place are counted one after the other.
    await db.execute(sql`select pg_advisory_xact_lock(hashtext(${`guardians:${input.childId}`}))`);
    const linked = await db.select({ adultId: guardians.adultId }).from(guardians).where(eq(guardians.childId, input.childId));
    if (linked.some((g) => g.adultId === input.adultId)) return "already";
    if (linked.length >= MAX_GUARDIANS) return "full";
    await db.insert(guardians).values(input);
    return "linked";
  });
}

export async function unlinkGuardian(adultId: string, childId: string): Promise<boolean> {
  return (await (await getDb()).delete(guardians).where(link(adultId, childId)).returning({ adultId: guardians.adultId })).length > 0;
}

export async function setShares(adultId: string, childId: string, shares: Shares): Promise<boolean> {
  return (await (await getDb()).update(guardians).set({ shares }).where(link(adultId, childId)).returning({ adultId: guardians.adultId })).length > 0;
}

export async function setGuardianConsent(adultId: string, childId: string, consent: NonNullable<Guardian["consent"]>): Promise<boolean> {
  return (await (await getDb()).update(guardians).set({ consent }).where(link(adultId, childId)).returning({ adultId: guardians.adultId })).length > 0;
}
