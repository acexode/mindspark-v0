/**
 * How long the evidence-log reads behind Home, Profile and every tutor turn take on a busy student's log.
 * Builds a synthetic log in a temporary folder (never .dev-data) and times the reads in the chosen store.
 *
 *   npm run bench:evidence -- file 20000
 *   npm run bench:evidence -- db 20000
 *
 * Prints the median of several runs, in milliseconds, after one warm-up run.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const mode = process.argv[2] === "db" ? "db" : "file";
const total = Number(process.argv[3] ?? 20_000);
const RUNS = 7;

const dir = mkdtempSync(path.join(tmpdir(), `mindspark-bench-${mode}-`));
process.env.MINDSPARK_STORE = mode;
process.env.MINDSPARK_DATA_DIR = dir;
process.env.MINDSPARK_DB_DIR = path.join(dir, "db");
delete process.env.DATABASE_URL;

async function main(): Promise<void> {
  const { appendEvidence, readEvidence } = await import("@/lib/server/evidence/store");
  const { readLearningMemory } = await import("@/lib/server/learning-memory/service");
  const { readCalibration } = await import("@/lib/server/confidence/calibration");
  const { getContentIndex } = await import("@/lib/content/loader");
  const { DEFAULT_STUDENT_PROFILE } = await import("@/lib/domain/student/types");
  const { localDate } = await import("@/lib/domain/student/activity");
  const { closeDb } = await import("@/lib/server/db/client");
  type EvidenceEvent = Parameters<typeof appendEvidence>[1][number];

  // Real subtopic and question ids, so memory derivation does its real lookups.
  const index = getContentIndex();
  const subtopics = [...index.questionsBySubtopicId.entries()].filter(([, qs]) => qs.length > 0).slice(0, 60);
  const profileId = "bench-profile";
  const now = Date.now();
  const spanMs = 365 * 24 * 3600 * 1000; // a year of work, so about half is inside the 180-day window

  const events: EvidenceEvent[] = [];
  for (let i = 0; i < total; i++) {
    const at = new Date(now - spanMs + Math.floor((spanMs * i) / total)).toISOString();
    const [sub, questions] = subtopics[i % subtopics.length]!;
    const q = questions[(i * 7) % questions.length]!;
    if (i % 10 === 9) events.push({ k: "lesson", at, sub });
    else events.push({ k: "answer", at, q: q.id, sub, ok: i % 3 !== 0, src: "practice", opt: "a", ms: 20_000 + (i % 50) * 1000, conf: ((i % 3) + 1) as 1 | 2 | 3 });
  }
  const t0 = performance.now();
  for (let i = 0; i < events.length; i += 2_000) await appendEvidence(profileId, events.slice(i, i + 2_000));
  console.log(`${mode}: wrote ${total} events in ${Math.round(performance.now() - t0)} ms`);

  const profile = { ...DEFAULT_STUDENT_PROFILE, onboarded: true };
  const today = localDate();
  const time = async (label: string, fn: () => Promise<unknown>) => {
    await fn();
    const runs: number[] = [];
    for (let i = 0; i < RUNS; i++) {
      const start = performance.now();
      await fn();
      runs.push(performance.now() - start);
    }
    runs.sort((a, b) => a - b);
    console.log(`${mode}: ${label.padEnd(44)} median ${runs[Math.floor(RUNS / 2)]!.toFixed(1)} ms  (min ${runs[0]!.toFixed(1)}, max ${runs.at(-1)!.toFixed(1)})`);
  };

  await time("readEvidence (whole log)", () => readEvidence(profileId));
  await time("readLearningMemory (180 days, 5 kinds)", () => readLearningMemory(profile, profileId, today));
  await time("readCalibration (all answers)", () => readCalibration(profileId));
  await closeDb();
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => rmSync(dir, { recursive: true, force: true }));
