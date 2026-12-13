import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { MockKind } from "@/lib/domain/utme/types";

/**
 * Mock exam sessions, file-backed per profile behind a narrow interface (like the materials store),
 * so a database can replace it without touching a page. The server owns the clock: startedAt and
 * deadline are written here, never taken from the browser.
 */
export interface MockSection {
  subjectId: string;
  questionIds: string[];
}

export interface MockSession {
  id: string;
  kind: MockKind;
  sections: MockSection[];
  startedAt: string;
  /** ISO time after which answers are no longer accepted (plus a short grace period). */
  deadline: string;
  answers: Record<string, string>;
  flagged: string[];
  /** Parts that were short of questions, so the review can say so honestly. */
  shortfall: Array<{ subjectId: string; label: string; missing: number }>;
  submittedAt?: string;
  /** Filled on submission: question id -> correct. */
  marks?: Record<string, boolean>;
}

const KEEP = 20;
export const GRACE_MS = 30_000;

function dataDir(): string {
  return path.join(process.env.MINDSPARK_DATA_DIR ?? path.join(process.cwd(), ".dev-data"), "utme-mocks");
}

function fileFor(profileId: string): string {
  if (!/^[a-zA-Z0-9-]+$/.test(profileId)) throw new Error("Invalid profile id");
  return path.join(dataDir(), `${profileId}.json`);
}

function readAll(profileId: string): MockSession[] {
  const file = fileFor(profileId);
  if (!existsSync(file)) return [];
  try {
    return JSON.parse(readFileSync(file, "utf-8")) as MockSession[];
  } catch {
    return [];
  }
}

function writeAll(profileId: string, sessions: MockSession[]): void {
  mkdirSync(dataDir(), { recursive: true });
  writeFileSync(fileFor(profileId), `${JSON.stringify(sessions.slice(0, KEEP))}\n`);
}

export function getMock(profileId: string, id: string): MockSession | null {
  return readAll(profileId).find((s) => s.id === id) ?? null;
}

/** The unsubmitted session still inside its time, if any. One at a time. */
export function activeMock(profileId: string, now = Date.now()): MockSession | null {
  return readAll(profileId).find((s) => !s.submittedAt && Date.parse(s.deadline) + GRACE_MS > now) ?? null;
}

export function listMocks(profileId: string): MockSession[] {
  return readAll(profileId);
}

export function saveMock(profileId: string, session: MockSession): void {
  const rest = readAll(profileId).filter((s) => s.id !== session.id);
  writeAll(profileId, [session, ...rest]);
}

export function clearMocksFor(profileId: string): void {
  const file = fileFor(profileId);
  if (existsSync(file)) rmSync(file);
}
