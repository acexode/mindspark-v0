import { randomUUID } from "node:crypto";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { filterEvents } from "@/lib/domain/evidence/log";
import { evidenceEventSchema, type EvidenceEvent } from "@/lib/domain/evidence/types";
import type { Db } from "@/lib/server/db/client";
import { evidenceEvents } from "@/lib/server/db/schema";
import type { EvidenceStore } from "./store";

/**
 * The evidence log in Postgres (Neon when hosted, PGlite on a hub or desktop). One row per event; the event
 * itself is the jsonb payload, validated on the way out like a line of the file log. Compaction is not needed
 * here: the table is indexed by profile and time, and old rows can be summarised by a job later.
 */
export function createDbEvidenceStore(getDb: () => Promise<Db>): EvidenceStore {
  return {
    async append(profileId, events) {
      if (events.length === 0) return;
      const db = await getDb();
      await db.insert(evidenceEvents).values(
        events.map((event) => ({ id: randomUUID(), profileId, at: event.at, kind: event.k, payload: event })),
      );
    },
    async read(profileId, query = {}) {
      const db = await getDb();
      const conditions = [eq(evidenceEvents.profileId, profileId)];
      if (query.since) conditions.push(gte(evidenceEvents.at, query.since));
      if (query.kinds?.length) conditions.push(inArray(evidenceEvents.kind, [...query.kinds]));
      const rows = await db
        .select({ payload: evidenceEvents.payload })
        .from(evidenceEvents)
        .where(and(...conditions))
        .orderBy(asc(evidenceEvents.at), asc(evidenceEvents.recordedAt));
      const events: EvidenceEvent[] = [];
      for (const row of rows) {
        const parsed = evidenceEventSchema.safeParse(row.payload);
        if (parsed.success) events.push(parsed.data);
      }
      // The subject filter matches dotted id prefixes, so it stays in the shared domain helper.
      return filterEvents(events, query);
    },
    async clear(profileId) {
      const db = await getDb();
      await db.delete(evidenceEvents).where(eq(evidenceEvents.profileId, profileId));
    },
  };
}
