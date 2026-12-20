import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countsBySubtopic } from "@/lib/domain/evidence/compaction";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { appendEvidence, clearEvidenceFor, createFileEvidenceStore, logEvidence, readEvidence, setEvidenceStore, type EvidenceStore } from "./store";

const ID = "1b7a2c3d-0000-4000-8000-000000000001";
const SUB = "sec.mathematics.algebra.linear-equations";
const answer = (at: string, ok = true): EvidenceEvent => ({ k: "answer", at, q: `${SUB}.q001`, sub: SUB, ok, src: "quiz" });

let dir: string;
let previous: EvidenceStore;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "mindspark-evidence-"));
  process.env.MINDSPARK_DATA_DIR = dir;
  previous = setEvidenceStore(createFileEvidenceStore());
});

afterEach(() => {
  setEvidenceStore(previous);
  rmSync(dir, { recursive: true, force: true });
  delete process.env.MINDSPARK_DATA_DIR;
  vi.restoreAllMocks();
});

const logFile = () => path.join(dir, "evidence", `${ID}.jsonl`);

describe("evidence store", () => {
  it("appends and reads back in order, one line per event", async () => {
    await appendEvidence(ID, [answer("2026-01-01T00:00:00.000Z")]);
    await appendEvidence(ID, [{ k: "lesson", at: "2026-01-02T00:00:00.000Z", sub: SUB }, { k: "exam", at: "2026-01-03T00:00:00.000Z", session: "m1", kind: "utme-full" }]);
    expect((await readEvidence(ID)).map((e) => e.k)).toEqual(["answer", "lesson", "exam"]);
    expect(readFileSync(logFile(), "utf-8").trim().split("\n")).toHaveLength(3);
  });

  it("filters by time, kind and subject", async () => {
    await appendEvidence(ID, [answer("2026-01-01T00:00:00.000Z"), { k: "lesson", at: "2026-02-01T00:00:00.000Z", sub: "sec.physics.motion.speed" }, answer("2026-03-01T00:00:00.000Z")]);
    expect(await readEvidence(ID, { since: "2026-02-01T00:00:00.000Z" })).toHaveLength(2);
    expect(await readEvidence(ID, { kinds: ["lesson"] })).toHaveLength(1);
    expect(await readEvidence(ID, { subjectId: "sec.mathematics" })).toHaveLength(2);
  });

  it("reads nothing for a profile with no log", async () => {
    expect(await readEvidence(ID)).toEqual([]);
  });

  it("skips a corrupt line, reports its number only, and keeps the rest", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await appendEvidence(ID, [answer("2026-01-01T00:00:00.000Z")]);
    writeFileSync(logFile(), `${readFileSync(logFile(), "utf-8")}{"k":"answer","secret":"half\n`);
    await appendEvidence(ID, [answer("2026-01-02T00:00:00.000Z")]);
    expect(await readEvidence(ID)).toHaveLength(2);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("lines 2"));
    expect(String(warn.mock.calls[0][0])).not.toContain("secret");
  });

  it("refuses a profile id that could leave the folder", async () => {
    await expect(appendEvidence("../escape", [answer("2026-01-01T00:00:00.000Z")])).rejects.toThrow("Invalid profile id");
  });

  it("clears a profile's log on reset", async () => {
    await appendEvidence(ID, [answer("2026-01-01T00:00:00.000Z")]);
    await clearEvidenceFor(ID);
    expect(existsSync(logFile())).toBe(false);
    expect(await readEvidence(ID)).toEqual([]);
  });

  it("compacts past the size limit, keeping counts exact", async () => {
    setEvidenceStore(createFileEvidenceStore({ compactAtBytes: 2_000, now: () => new Date("2026-12-01T00:00:00.000Z") }));
    const old = Array.from({ length: 30 }, (_, i) => answer(`2024-0${1 + (i % 9)}-01T00:00:00.000Z`, i % 3 !== 0));
    const recent = [answer("2026-11-01T00:00:00.000Z", false)];
    await appendEvidence(ID, old);
    await appendEvidence(ID, recent);
    const after = await readEvidence(ID);
    expect(after.map((e) => e.k)).toEqual(["summary", "answer"]);
    expect(countsBySubtopic(after)).toEqual(countsBySubtopic([...old, ...recent]));
    expect(existsSync(`${logFile()}.${process.pid}.tmp`)).toBe(false);
  });
});

describe("logEvidence", () => {
  it("never throws, logs without the events, and writes nothing without a profile", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(logEvidence("../bad", [answer("2026-01-01T00:00:00.000Z")])).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).not.toContain(SUB);
    await logEvidence(null, [answer("2026-01-01T00:00:00.000Z")]);
    expect(existsSync(path.join(dir, "evidence"))).toBe(false);
  });
});
