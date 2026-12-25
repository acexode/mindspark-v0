import { count, eq } from "drizzle-orm";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import { mockSessions } from "@/lib/server/db/schema";
import type { ProfileEraser } from "@/lib/server/erasure/types";
import { createFileMockRepo } from "./mock-repo";

/**
 * Every per-profile session store made with `createMockStore(name)`: `.dev-data/<name>/<profile>.json` in file mode,
 * rows of `mock_sessions` with `store = name` in database mode. A new session store name must be added here;
 * `tests/guards/erasure-coverage.test.ts` checks the source for any that are not.
 */
export const SESSION_STORES = ["utme-mocks", "ssce-mocks", "teach-back", "workspace-drafts", "arena-matches", "homework", "igcse-papers"] as const;

interface SessionCleaner {
  erase(profileId: string): Promise<void>;
  holds(profileId: string): Promise<boolean>;
}

function fileCleaner(): SessionCleaner {
  const repos = SESSION_STORES.map((name) => createFileMockRepo(fileDataDir, name));
  return {
    erase: async (profileId) => {
      for (const repo of repos) await repo.clear(profileId);
    },
    holds: async (profileId) => {
      for (const repo of repos) if ((await repo.list(profileId)).length > 0) return true;
      return false;
    },
  };
}

function dbCleaner(): SessionCleaner {
  // Every row for the profile, whatever store it is under: a store missing from the list above still goes here.
  return {
    erase: async (profileId) => {
      await (await getDb()).delete(mockSessions).where(eq(mockSessions.profileId, profileId));
    },
    holds: async (profileId) => {
      const [row] = await (await getDb()).select({ n: count() }).from(mockSessions).where(eq(mockSessions.profileId, profileId));
      return (row?.n ?? 0) > 0;
    },
  };
}

const cleaner = byMode<SessionCleaner>({ file: fileCleaner, db: dbCleaner });

/** Exam papers (UTME, WAEC/NECO, IGCSE), Teach Me Back answers and workspace drafts: their part in deleting a student. */
export const sessionsEraser: ProfileEraser = {
  name: "sessions",
  holdsWhat: "UTME, WAEC/NECO and IGCSE papers (answers, timings, marks ticked, coach notes), the text of Teach Me Back answers, unfinished maths workspace lines and Arena matches (questions, answers, times) and homework sessions (the questions, help and working)",
  tables: ["mock_sessions"],
  erase: (profileId) => cleaner().erase(profileId),
  holds: (profileId) => cleaner().holds(profileId),
};
