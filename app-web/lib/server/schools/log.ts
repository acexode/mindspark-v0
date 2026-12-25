import { and, desc, eq, isNull } from "drizzle-orm";
import type { LogAction, LogEntry } from "@/lib/domain/schools/types";
import { getDb } from "@/lib/server/db/client";
import { accessLog } from "@/lib/server/db/schema";
import { toLog } from "./rows";

export interface Happening {
  action: LogAction;
  /** One plain sentence, as the person it was done to or the school will read it. */
  said: string;
  actor: { id: string; name: string };
  /** The student it was done to: their profile id. They are told about it. */
  aboutId?: string;
  schoolId?: string;
}

/** Writes something down in the record. Do it in the same transaction as the thing itself, so neither is there alone. */
export async function record({ actor, ...entry }: Happening): Promise<void> {
  await (await getDb()).insert(accessLog).values({ id: crypto.randomUUID(), actorId: actor.id, actorName: actor.name, ...entry });
}

/** What was done to this student that they have not been shown yet. Oldest news last. */
export async function unseenAbout(profileId: string): Promise<LogEntry[]> {
  const rows = await (await getDb()).select().from(accessLog).where(and(eq(accessLog.aboutId, profileId), isNull(accessLog.seenAt))).orderBy(desc(accessLog.at)).limit(20);
  return rows.map(toLog);
}

export async function allAbout(profileId: string, limit = 100): Promise<LogEntry[]> {
  return (await (await getDb()).select().from(accessLog).where(eq(accessLog.aboutId, profileId)).orderBy(desc(accessLog.at)).limit(limit)).map(toLog);
}

export async function markSeen(profileId: string, now = new Date()): Promise<void> {
  await (await getDb()).update(accessLog).set({ seenAt: now.toISOString() }).where(and(eq(accessLog.aboutId, profileId), isNull(accessLog.seenAt)));
}
