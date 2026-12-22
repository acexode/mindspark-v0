// @vitest-environment node
import { MockLanguageModelV1 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { cellCentre, cleanNotes, notePlace } from "@/lib/domain/board/notes";
import type { TutorProvider } from "@/lib/server/ai/providers";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/profile/tutor-key-store", () => ({ getTutorKey: async () => null }));
const { notesOn } = await import("./notes");

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

function provider(name: TutorProvider["name"], reply: string) {
  const prompts: string[] = [];
  const model = new MockLanguageModelV1({
    doGenerate: async ({ prompt }) => {
      prompts.push(JSON.stringify(prompt));
      return { text: reply, finishReason: "stop", usage: { promptTokens: 1, completionTokens: 1 }, rawCall: { rawPrompt: null, rawSettings: {} } };
    },
  });
  return { prompts, provider: { name, modelId: "fake", model, timeoutMs: 1_000 } as TutorProvider };
}

describe("notes from the model", () => {
  it("are cleaned: good first, unknown squares become the whole drawing, repeats and dashes gone", () => {
    const notes = cleanNotes([
      { target: "z9", kind: "hint", text: "What does this arrow show?" },
      { target: "b2", kind: "error", text: "This side is not labelled — add its length." },
      { target: "C3", kind: "good", text: "Your axes are neat." },
      { target: "C4", kind: "good", text: "your axes are neat." },
    ]);
    expect(notes).toEqual([
      { target: "C3", kind: "good", text: "Your axes are neat." },
      { target: "B2", kind: "error", text: "This side is not labelled, add its length." },
      { target: "all", kind: "hint", text: "What does this arrow show?" },
    ]);
  });

  it("only call something wrong when the model's own checks found it wrong, and never show the checks", async () => {
    const note = { target: "D3", kind: "error" as const, text: "Check where the ammeter goes." };
    const check = (verdict: "right" | "wrong" | "unsure") => ({ rule: "An ammeter is in series.", seen: "It is in the main loop.", verdict });
    expect(cleanNotes([note], [check("right"), check("unsure")])[0]!.kind).toBe("hint");
    expect(cleanNotes([note], [check("right"), check("wrong")])[0]!.kind).toBe("error");
    const fake = provider("ai", JSON.stringify({ topic: "A circuit", checks: [check("wrong")], notes: [note] }));
    const result = await notesOn({ picture: { data: PNG, mimeType: "image/png" }, objects: "" }, { providers: [fake.provider] });
    expect(result).toEqual({ ok: true, notes: [note] });
  });

  it("land on the paper where the square was", () => {
    expect(cellCentre("A1")).toEqual({ across: 1 / 12, down: 1 / 8 });
    expect(cellCentre("G1")).toBeNull();
    expect(cellCentre("A5")).toBeNull();
    expect(notePlace({ target: "F4", kind: "good", text: "" }, { minX: 0, maxX: 12, minY: 0, maxY: 8 })).toEqual({ x: 11, y: 1 });
  });
});

describe("asking", () => {
  it("sends the question and the student's words as data, and returns clean notes", async () => {
    const fake = provider("ai", '{"notes":[{"target":"A1","kind":"good","text":"Clear labels."}]}');
    const result = await notesOn({ picture: { data: PNG, mimeType: "image/png" }, objects: "Point A", ask: "Is my angle right?", question: "Find x." }, { providers: [fake.provider] });
    expect(result).toEqual({ ok: true, notes: [{ target: "A1", kind: "good", text: "Clear labels." }] });
    expect(fake.prompts[0]).toContain("Is my angle right?");
    expect(fake.prompts[0]).toContain("Find x.");
  });

  it("never asks the local model, and says plainly that it needs the online one", async () => {
    const local = provider("ollama", "{}");
    const result = await notesOn({ picture: { data: PNG, mimeType: "image/png" }, objects: "" }, { providers: [local.provider] });
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining("online tutor") });
    expect(local.prompts).toHaveLength(0);
  });

  it("does not show a reply that is not notes", async () => {
    const bad = provider("ai", "The drawing is lovely!");
    expect((await notesOn({ picture: { data: PNG, mimeType: "image/png" }, objects: "" }, { providers: [bad.provider] })).ok).toBe(false);
  });
});
