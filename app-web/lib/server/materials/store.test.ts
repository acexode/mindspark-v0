// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { MAX_MATERIALS } from "@/lib/domain/materials/limits";
import type { MaterialQuestion } from "@/lib/domain/materials/questions";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import * as extract from "./extract";
import * as store from "./store";

vi.mock("server-only", () => ({}));

const base = { title: "Notes", source: "paste" as const, text: "x".repeat(200), totalChars: 200, usedChars: 200, truncated: false };
const question = (id: string): MaterialQuestion => ({ id, stem: "What is the answer?", options: ["a", "b", "c", "d"], correctIndex: 2, explanation: "Because.", evidence: "quoted words here" });

describe.each(STORE_MODES)("materials store (%s)", (mode) => {
  useStoreMode(mode);

  it("keeps each student's materials separate", async () => {
    const profile = newProfileId();
    await store.createMaterial(profile, base);
    expect(await store.listMaterials(profile)).toHaveLength(1);
    expect(await store.listMaterials("someone-else")).toHaveLength(0);
  });

  it("saves outputs, and replacing the questions clears the attempts that belonged to the old ones", async () => {
    const profile = newProfileId();
    const created = await store.createMaterial(profile, base);
    if (!created.ok) throw new Error("expected a material");
    const id = created.material.id;

    await store.saveOutputs(profile, id, { explanation: "An explanation.", questions: [question("q1")] });
    await store.recordAttempt(profile, id, "q1", true);
    expect(await store.getMaterial(profile, id)).toMatchObject({ explanation: "An explanation.", attempts: { q1: true } });

    await store.saveOutputs(profile, id, { questions: [question("q2")] });
    const after = await store.getMaterial(profile, id);
    expect(after?.explanation).toBe("An explanation.");
    expect(after?.questions.map((q) => q.id)).toEqual(["q2"]);
    expect(after?.attempts).toEqual({});
    expect(await store.saveOutputs(profile, "m-missing", { explanation: "x" })).toBeNull();
  });

  it("ignores an attempt on a question that is not in the material", async () => {
    const profile = newProfileId();
    const created = await store.createMaterial(profile, base);
    if (!created.ok) throw new Error("expected a material");
    await store.recordAttempt(profile, created.material.id, "nope", true);
    expect((await store.getMaterial(profile, created.material.id))?.attempts).toEqual({});
  });

  it("lists newest first, stops at the per-student limit, deletes, and clears everything on reset", async () => {
    const profile = newProfileId();
    for (let i = 0; i < MAX_MATERIALS; i++) await store.createMaterial(profile, { ...base, title: `Notes ${i}` });
    expect(await store.createMaterial(profile, base)).toEqual({ ok: false, reason: "full" });

    const listed = await store.listMaterials(profile);
    expect(listed.map((m) => m.createdAt)).toEqual([...listed.map((m) => m.createdAt)].sort().reverse());
    const [first] = listed;
    expect(await store.deleteMaterial(profile, first.id)).toBe(true);
    expect(await store.deleteMaterial(profile, first.id)).toBe(false);
    expect(await store.listMaterials(profile)).toHaveLength(MAX_MATERIALS - 1);

    await store.clearMaterialsFor(profile);
    expect(await store.listMaterials(profile)).toEqual([]);
  });

  const topic = { topic: "How enzymes work", depth: "standard" as const, difficulty: "mixed" as const, questionCount: 10 };

  it("creates a topic material with no text, then fills it in when the guide is saved", async () => {
    const profile = newProfileId();
    const created = await store.createMaterial(profile, { title: "How enzymes work", source: "topic", text: "", totalChars: 0, usedChars: 0, truncated: false, topic });
    expect(created.ok && created.material.topic?.topic).toBe("How enzymes work");
    const id = created.ok ? created.material.id : "";

    const guide = "## What you will learn\nEnzymes speed up reactions.";
    const saved = await store.saveOutputs(profile, id, { guide, questions: [question("q1")] });
    expect(saved?.text).toBe(guide);
    expect(saved?.totalChars).toBe(guide.length);
    expect(saved?.questions).toHaveLength(1);
    // Writing the guide again must not wipe what the student asked, only the guide and questions it replaces.
    await store.appendChat(profile, id, [{ role: "student", text: "Why?" }, { role: "tutor", text: "Because." }]);
    await store.saveOutputs(profile, id, { guide: "## New\nText." });
    expect((await store.getMaterial(profile, id))?.chat).toHaveLength(2);
  });

  it("keeps the conversation, trims it to the most recent messages, and clears it on request", async () => {
    const profile = newProfileId();
    const created = await store.createMaterial(profile, base);
    const id = created.ok ? created.material.id : "";
    for (let i = 0; i < 15; i++) await store.appendChat(profile, id, [{ role: "student", text: `q${i}` }, { role: "tutor", text: `a${i}` }]);
    const chat = (await store.getMaterial(profile, id))?.chat ?? [];
    expect(chat).toHaveLength(20);
    expect(chat.at(-1)?.text).toBe("a14");
    expect(chat[0]?.text).toBe("q5");

    await store.clearChat(profile, id);
    expect((await store.getMaterial(profile, id))?.chat).toEqual([]);
  });

  it("ignores a conversation for a material that does not exist", async () => {
    await expect(store.appendChat(newProfileId(), "m-missing", [{ role: "student", text: "hi" }])).resolves.toBeUndefined();
  });
});

describe("extracting text", () => {
  const bytes = (text: string) => new TextEncoder().encode(text);
  const paragraph = "The cell membrane is a thin barrier made of a phospholipid bilayer. ".repeat(3);

  it("reads pasted and plain-text input", async () => {
    expect(extract.fromPastedText(paragraph).source).toBe("paste");
    expect((await extract.fromUpload("notes.txt", bytes(paragraph))).source).toBe("txt");
    expect((await extract.fromUpload("notes.MD", bytes(`# Cells\n\n${paragraph}`))).source).toBe("md");
  });

  it("refuses what it should: too little text, wrong types, fake files, empty and oversized files", async () => {
    expect(() => extract.fromPastedText("too short")).toThrow(/not enough text/i);
    await expect(extract.fromUpload("notes.exe", bytes(paragraph))).rejects.toThrow(/\.pdf, \.docx/);
    await expect(extract.fromUpload("fake.pdf", bytes(paragraph))).rejects.toThrow(/not a real PDF/);
    await expect(extract.fromUpload("fake.docx", bytes(paragraph))).rejects.toThrow(/not a real Word/);
    await expect(extract.fromUpload("empty.txt", new Uint8Array())).rejects.toThrow(/empty/);
    await expect(extract.fromUpload("big.txt", new Uint8Array(6 * 1024 * 1024).fill(97))).rejects.toThrow(/too big/);
    await expect(extract.fromUpload("binary.txt", new Uint8Array([97, 0, 98, 0]))).rejects.toThrow(/text file/);
  });
});
