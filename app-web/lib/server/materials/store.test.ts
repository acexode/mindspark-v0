import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_MATERIALS } from "@/lib/domain/materials/limits";
import type { MaterialQuestion } from "@/lib/domain/materials/questions";

vi.mock("server-only", () => ({}));

let dir: string;
let store: typeof import("./store");
let extract: typeof import("./extract");

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "mindspark-materials-"));
  process.env.MINDSPARK_DATA_DIR = dir;
  store = await import("./store");
  extract = await import("./extract");
});
afterAll(() => {
  delete process.env.MINDSPARK_DATA_DIR;
  rmSync(dir, { recursive: true, force: true });
});

const base = { title: "Notes", source: "paste" as const, text: "x".repeat(200), totalChars: 200, usedChars: 200, truncated: false };
const question = (id: string): MaterialQuestion => ({ id, stem: "What is the answer?", options: ["a", "b", "c", "d"], correctIndex: 2, explanation: "Because.", evidence: "quoted words here" });

describe("materials store", () => {
  let profile: string;
  beforeEach(() => {
    profile = `profile-${Math.random().toString(36).slice(2)}`;
  });

  it("keeps each student's materials separate", () => {
    store.createMaterial(profile, base);
    expect(store.listMaterials(profile)).toHaveLength(1);
    expect(store.listMaterials("someone-else")).toHaveLength(0);
  });

  it("saves outputs, and replacing the questions clears the attempts that belonged to the old ones", () => {
    const created = store.createMaterial(profile, base);
    if (!created.ok) throw new Error("expected a material");
    const id = created.material.id;

    store.saveOutputs(profile, id, { explanation: "An explanation.", questions: [question("q1")] });
    store.recordAttempt(profile, id, "q1", true);
    expect(store.getMaterial(profile, id)).toMatchObject({ explanation: "An explanation.", attempts: { q1: true } });

    store.saveOutputs(profile, id, { questions: [question("q2")] });
    const after = store.getMaterial(profile, id);
    expect(after?.explanation).toBe("An explanation.");
    expect(after?.questions.map((q) => q.id)).toEqual(["q2"]);
    expect(after?.attempts).toEqual({});
  });

  it("ignores an attempt on a question that is not in the material", () => {
    const created = store.createMaterial(profile, base);
    if (!created.ok) throw new Error("expected a material");
    store.recordAttempt(profile, created.material.id, "nope", true);
    expect(store.getMaterial(profile, created.material.id)?.attempts).toEqual({});
  });

  it("stops at the per-student limit, deletes, and clears everything on reset", () => {
    for (let i = 0; i < MAX_MATERIALS; i++) store.createMaterial(profile, base);
    expect(store.createMaterial(profile, base)).toEqual({ ok: false, reason: "full" });

    const [first] = store.listMaterials(profile);
    expect(store.deleteMaterial(profile, first.id)).toBe(true);
    expect(store.deleteMaterial(profile, first.id)).toBe(false);
    expect(store.listMaterials(profile)).toHaveLength(MAX_MATERIALS - 1);

    store.clearMaterialsFor(profile);
    expect(store.listMaterials(profile)).toEqual([]);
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
