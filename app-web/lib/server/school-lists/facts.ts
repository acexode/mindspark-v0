import "server-only";
import { inArray, sql } from "drizzle-orm";
import type { MasteryMap } from "@/lib/domain/mastery/mastery";
import type { AccountFacts } from "@/lib/domain/school-lists/status";
import type { ActivityLog } from "@/lib/domain/student/activity";
import { accountsForProfiles } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db/client";
import { profiles } from "@/lib/server/db/schema";

/**
 * The few things staff pages need out of students' own records, picked by name in the query itself. Whole profiles are
 * never read for them, so what a student writes or asks can't reach a page by accident. Database mode only, like schools.
 */
export interface LoginFacts extends AccountFacts {
  signInName: string;
}

/**
 * Accounts and whether they have been used. A password somebody else chose, on an account that never agreed to the privacy
 * notice, belongs to a slip nobody has used yet.
 */
export async function loginFacts(profileIds: readonly string[]): Promise<Map<string, LoginFacts>> {
  const accounts = await accountsForProfiles(profileIds);
  const temporary = [...accounts.values()].filter((a) => a.temporaryPassword).map((a) => a.profileId);
  const agreed = new Set<string>();
  if (temporary.length > 0) {
    const rows = await (await getDb()).select({ id: profiles.id, agreed: sql<boolean>`${profiles.data}->'consent' is not null` }).from(profiles).where(inArray(profiles.id, temporary));
    for (const r of rows) if (r.agreed) agreed.add(r.id);
  }
  return new Map([...accounts].map(([id, a]) => [id, { signInName: a.signInName, temporaryPassword: a.temporaryPassword, used: !a.temporaryPassword || agreed.has(id) }]));
}

export async function masteryOf(profileIds: readonly string[]): Promise<Map<string, MasteryMap>> {
  if (profileIds.length === 0) return new Map();
  const rows = await (await getDb()).select({ id: profiles.id, mastery: sql<MasteryMap | null>`${profiles.data}->'mastery'` }).from(profiles).where(inArray(profiles.id, [...profileIds]));
  return new Map(rows.map((r) => [r.id, r.mastery ?? {}]));
}

/** Which days each studied, and how much: numbers a day, never what. */
export async function activityOf(profileIds: readonly string[]): Promise<Map<string, ActivityLog>> {
  if (profileIds.length === 0) return new Map();
  const rows = await (await getDb()).select({ id: profiles.id, activity: sql<ActivityLog | null>`${profiles.data}->'activity'` }).from(profiles).where(inArray(profiles.id, [...profileIds]));
  return new Map(rows.map((r) => [r.id, r.activity ?? {}]));
}

export async function patternsOf(profileIds: readonly string[]): Promise<Map<string, unknown>> {
  if (profileIds.length === 0) return new Map();
  const rows = await (await getDb()).select({ id: profiles.id, patterns: sql<unknown>`${profiles.data}->'misconceptions'` }).from(profiles).where(inArray(profiles.id, [...profileIds]));
  return new Map(rows.map((r) => [r.id, r.patterns]));
}
