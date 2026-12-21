import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { COMPACT_AT_BYTES, compactEvents, compactionCutoff } from "@/lib/domain/evidence/compaction";
import { filterEvents, parseLog, serialiseEvent } from "@/lib/domain/evidence/log";
import type { EvidenceEvent, EvidenceQuery } from "@/lib/domain/evidence/types";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import { createDbEvidenceStore } from "./db-store";
import type { ProfileEraser } from "@/lib/server/erasure/types";

/**
 * The learning evidence log: append-only, one JSON line per event, one file per profile under
 * `.dev-data/evidence/`. It lives apart from the profile because it grows with every answer, and the profile
 * file is rewritten on every save.
 *
 * Callers use only the three async functions below (and `logEvidence`, which never throws). They are async so a
 * database can replace the file without touching a caller; the file implementation itself is synchronous.
 */
export interface EvidenceStore {
  append(profileId: string, events: readonly EvidenceEvent[]): void | Promise<void>;
  read(profileId: string, query?: EvidenceQuery): EvidenceEvent[] | Promise<EvidenceEvent[]>;
  clear(profileId: string): void | Promise<void>;
}

function dataDir(): string {
  return path.join(fileDataDir(), "evidence");
}

function fileFor(profileId: string): string {
  // Session ids are UUIDs; anything else could point outside the folder.
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(profileId)) throw new Error("Invalid profile id");
  return path.join(dataDir(), `${profileId}.jsonl`);
}

function readFile(profileId: string, query: EvidenceQuery = {}): EvidenceEvent[] {
  const file = fileFor(profileId);
  if (!existsSync(file)) return [];
  const { events, corrupt } = parseLog(readFileSync(file, "utf-8"), query);
  if (corrupt.length > 0) {
    // Line numbers only: never the content, which may be half an event.
    console.warn(`[evidence] skipped ${corrupt.length} unreadable line(s) in one log (lines ${corrupt.slice(0, 5).join(", ")}${corrupt.length > 5 ? ", ..." : ""})`);
  }
  return events;
}

export interface FileStoreOptions {
  /** Log size that triggers compaction. */
  compactAtBytes?: number;
  now?: () => Date;
}

export function createFileEvidenceStore({ compactAtBytes = COMPACT_AT_BYTES, now = () => new Date() }: FileStoreOptions = {}): EvidenceStore {
  /** Size at the last compaction attempt, so a large log with nothing old enough is not re-read on every append. */
  const lastAttemptBytes = new Map<string, number>();

  const compactIfLarge = (profileId: string, file: string) => {
    const size = statSync(file).size;
    if (size < compactAtBytes) return;
    const last = lastAttemptBytes.get(profileId);
    if (last !== undefined && size < last * 1.1) return;
    lastAttemptBytes.set(profileId, size);

    const { events, folded } = compactEvents(readFile(profileId), compactionCutoff(now()));
    if (folded === 0) return;
    // Written aside and renamed over, so a crash mid-write never leaves half a log.
    const temp = `${file}.${process.pid}.tmp`;
    writeFileSync(temp, events.map(serialiseEvent).join(""), { mode: 0o600 });
    renameSync(temp, file);
    lastAttemptBytes.set(profileId, statSync(file).size);
  };

  return {
    append(profileId, events) {
      if (events.length === 0) return;
      const file = fileFor(profileId);
      const lines = events.map(serialiseEvent).join("");
      mkdirSync(dataDir(), { recursive: true });
      appendFileSync(file, lines, { mode: 0o600 });
      compactIfLarge(profileId, file);
    },
    read(profileId, query) {
      return filterEvents(readFile(profileId, query), query);
    },
    clear(profileId) {
      lastAttemptBytes.delete(profileId);
      rmSync(fileFor(profileId), { force: true });
    },
  };
}

/** File or database, chosen by MINDSPARK_STORE like every other store. */
const byModeStore = byMode<EvidenceStore>({
  file: () => createFileEvidenceStore(),
  db: () => createDbEvidenceStore(getDb),
});

/** Set by tests to replace the store; when null, the store follows MINDSPARK_STORE. */
let override: EvidenceStore | null = null;
const current = (): EvidenceStore => override ?? byModeStore();

/** For tests. Returns the previous store. */
export function setEvidenceStore(next: EvidenceStore): EvidenceStore {
  const previous = current();
  override = next;
  return previous;
}

export async function appendEvidence(profileId: string, events: readonly EvidenceEvent[]): Promise<void> {
  await current().append(profileId, events);
}

export async function readEvidence(profileId: string, query: EvidenceQuery = {}): Promise<EvidenceEvent[]> {
  // Oldest first in every store; the sort is stable, so events with the same time keep their append order.
  const events = await current().read(profileId, query);
  return [...events].sort((a, b) => a.at.localeCompare(b.at));
}

/** A student who resets their profile must not leave their history behind. */
/** The learning evidence log's part in deleting a student (lib/server/erasure). */
export const evidenceEraser: ProfileEraser = {
  name: "evidence",
  holdsWhat: "the learning evidence log: every answer, lesson, exam and tutor turn, with times",
  tables: ["evidence_events"],
  erase: (profileId) => clearEvidenceFor(profileId),
  holds: async (profileId) => (await readEvidence(profileId)).length > 0,
};

export async function clearEvidenceFor(profileId: string): Promise<void> {
  await current().clear(profileId);
}

/**
 * Records events for a graded answer or a visit. Never throws and never changes what the student sees:
 * a failure is logged (without the events) and the answer result stands. With no profile id there is no one
 * to record for, so nothing is written.
 */
export async function logEvidence(profileId: string | null | undefined, events: readonly EvidenceEvent[]): Promise<void> {
  if (!profileId || events.length === 0) return;
  try {
    await appendEvidence(profileId, events);
  } catch (error) {
    console.warn(`[evidence] could not record ${events.length} event(s): ${(error as Error)?.name ?? "error"}`);
  }
}
