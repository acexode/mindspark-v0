// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import { appendEvidence, clearEvidenceFor, logEvidence, readEvidence } from "./store";

vi.mock("server-only", () => ({}));

const answer = (q: string, sub: string, at: string, ok = true): EvidenceEvent => ({ k: "answer", at, q, sub, ok, src: "practice" });

/** The same contract for the JSON-lines file and the database, selected by MINDSPARK_STORE. */
describe.each(STORE_MODES)("evidence store (%s)", (mode) => {
  useStoreMode(mode);

  it("appends and reads back in time order", async () => {
    const id = newProfileId();
    await appendEvidence(id, [answer("sec.mathematics.algebra.expressions.q002", "sec.mathematics.algebra.expressions", "2026-12-02T10:00:00.000Z")]);
    await appendEvidence(id, [
      answer("sec.mathematics.algebra.expressions.q001", "sec.mathematics.algebra.expressions", "2026-12-01T10:00:00.000Z", false),
      { k: "lesson", at: "2026-12-03T10:00:00.000Z", sub: "sec.physics.motion.speed" },
    ]);
    const events = await readEvidence(id);
    expect(events.map((e) => e.at)).toEqual(["2026-12-01T10:00:00.000Z", "2026-12-02T10:00:00.000Z", "2026-12-03T10:00:00.000Z"]);
    expect(events[0]).toMatchObject({ k: "answer", ok: false });
  });

  it("filters by kind, date and subject", async () => {
    const id = newProfileId();
    await appendEvidence(id, [
      answer("sec.mathematics.algebra.expressions.q001", "sec.mathematics.algebra.expressions", "2026-11-01T10:00:00.000Z"),
      answer("sec.physics.motion.speed.q001", "sec.physics.motion.speed", "2026-12-01T10:00:00.000Z"),
      { k: "lesson", at: "2026-12-02T10:00:00.000Z", sub: "sec.mathematics.algebra.expressions" },
    ]);
    expect(await readEvidence(id, { kinds: ["lesson"] })).toHaveLength(1);
    expect(await readEvidence(id, { since: "2026-11-15T00:00:00.000Z" })).toHaveLength(2);
    expect(await readEvidence(id, { subjectId: "sec.mathematics" })).toHaveLength(2);
  });

  it("keeps profiles apart and clears one completely", async () => {
    const a = newProfileId();
    const b = newProfileId();
    await appendEvidence(a, [answer("sec.mathematics.algebra.expressions.q001", "sec.mathematics.algebra.expressions", "2026-12-01T10:00:00.000Z")]);
    await appendEvidence(b, [answer("sec.mathematics.algebra.expressions.q002", "sec.mathematics.algebra.expressions", "2026-12-01T10:00:00.000Z")]);
    await clearEvidenceFor(a);
    expect(await readEvidence(a)).toEqual([]);
    expect(await readEvidence(b)).toHaveLength(1);
  });

  it("logEvidence ignores a missing profile and never throws", async () => {
    await expect(logEvidence(null, [answer("q", "s", "2026-12-01T10:00:00.000Z")])).resolves.toBeUndefined();
  });
});
