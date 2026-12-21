// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { TeachBackAttempt } from "@/lib/domain/teach-back/types";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import { clearAttemptsFor, lastAttempt, NEVER, saveAttempt } from "./attempts";

const attempt = (id: string, answer: string): TeachBackAttempt => ({
  id,
  answer,
  marking: { mode: "quick", points: [{ id: "kp1", status: "covered", evidence: answer }], incorrect: [] },
  coverage: 100,
  savedAt: "2026-12-20T10:00:00.000Z",
  deadline: NEVER,
});

/** The last answer per subtopic, kept for rereading, in both stores. */
describe.each(STORE_MODES)("teach-back attempts (%s)", (mode) => {
  useStoreMode(mode);

  it("keeps the last attempt per subtopic and replaces it on the next", async () => {
    const id = newProfileId();
    const sub = "sec.mathematics.algebra.linear-equations";
    expect(await lastAttempt(id, sub)).toBeNull();
    await saveAttempt(id, attempt(sub, "first"));
    await saveAttempt(id, attempt("sec.mathematics.geometry.circle-theorems", "other"));
    await saveAttempt(id, attempt(sub, "second"));
    expect((await lastAttempt(id, sub))?.answer).toBe("second");
    expect(await lastAttempt(null, sub)).toBeNull();
    expect(await lastAttempt(newProfileId(), sub)).toBeNull();
  });

  it("clears with the profile", async () => {
    const id = newProfileId();
    await saveAttempt(id, attempt("sec.mathematics.algebra.expressions", "text"));
    await clearAttemptsFor(id);
    expect(await lastAttempt(id, "sec.mathematics.algebra.expressions")).toBeNull();
  });
});
