// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
const { clearDraftsFor, readDraft, saveDraft } = await import("./drafts");

describe.each(STORE_MODES)("workspace drafts (%s)", (mode) => {
  useStoreMode(mode);

  it("keeps the lines per problem, replaces them, and clears them", async () => {
    const profile = newProfileId();
    await saveDraft(profile, "q:sec.mathematics.algebra.linear-equations.q001", ["2x=4"]);
    await saveDraft(profile, "q:sec.mathematics.algebra.linear-equations.q002", ["x+1=3", "x=2"]);
    await saveDraft(profile, "q:sec.mathematics.algebra.linear-equations.q001", ["2x=4", "x=2"]);
    expect(await readDraft(profile, "q:sec.mathematics.algebra.linear-equations.q001")).toEqual(["2x=4", "x=2"]);
    expect(await readDraft(profile, "q:sec.mathematics.algebra.linear-equations.q002")).toEqual(["x+1=3", "x=2"]);
    expect(await readDraft(null, "q:sec.mathematics.algebra.linear-equations.q002")).toEqual([]);

    await saveDraft(profile, "q:sec.mathematics.algebra.linear-equations.q002", []);
    expect(await readDraft(profile, "q:sec.mathematics.algebra.linear-equations.q002")).toEqual([]);
    await clearDraftsFor(profile);
    expect(await readDraft(profile, "q:sec.mathematics.algebra.linear-equations.q001")).toEqual([]);
  });

  it("is reached by deleting a student", async () => {
    const { sessionsEraser } = await import("@/lib/server/exams/session-erasure");
    const profile = newProfileId();
    await saveDraft(profile, "q:sec.mathematics.algebra.linear-equations.q001", ["2x=4"]);
    expect(await sessionsEraser.holds(profile)).toBe(true);
    await sessionsEraser.erase(profile);
    expect(await readDraft(profile, "q:sec.mathematics.algebra.linear-equations.q001")).toEqual([]);
  });
});
