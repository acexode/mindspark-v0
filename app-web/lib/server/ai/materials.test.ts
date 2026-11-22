import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { runMaterialTask } = await import("./materials");
const { tutorProviders } = await import("./providers");

const SENTENCE = "The cell membrane controls which substances enter and leave the cell.";
const DOC = `${SENTENCE} ${"Cells are the basic unit of life. ".repeat(100)}\n\n${"Mitochondria release energy from glucose in respiration. ".repeat(100)}`;

const QUESTIONS_REPLY = JSON.stringify({
  questions: [
    {
      question: "What does the cell membrane control?",
      options: ["Which substances enter and leave", "The speed of mitosis", "The colour of cells", "The number of nuclei"],
      answer: 0,
      explanation: "It is selective about what crosses.",
      evidence: SENTENCE,
    },
    { question: "A question quoting something that is not in the text", options: ["a1", "b2", "c3", "d4"], answer: 1, evidence: "Photosynthesis happens in chloroplasts of plant leaves" },
  ],
});

const ONLINE = /groq\.com/;
const calls: { url: string; stream: boolean }[] = [];

function stubNetwork() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      const stream = typeof init?.body === "string" && init.body.includes('"stream":true');
      calls.push({ url, stream });
      if (ONLINE.test(url)) throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } });

      if (stream) {
        const chunk = (delta: object, finish: string | null) =>
          `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 0, model: "m", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
        const body = chunk({ role: "assistant", content: "Summary. " }, null) + chunk({ content: "Key idea." }, null) + chunk({}, "stop") + "data: [DONE]\n\n";
        return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
      }
      return new Response(
        JSON.stringify({ id: "x", object: "chat.completion", created: 0, model: "m", choices: [{ index: 0, message: { role: "assistant", content: QUESTIONS_REPLY }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }),
  );
}

const withKey = () => tutorProviders({}, "gsk_student_key_abcdefghijklmnop", "llama-3.1-8b-instant");

beforeEach(() => {
  calls.length = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("runMaterialTask", () => {
  it("explains and writes questions on the local model when the internet is down", async () => {
    stubNetwork();
    const events: { type: string; [key: string]: unknown }[] = [];
    const result = await runMaterialTask({ title: "Cells", text: DOC, task: "both", providers: withKey(), emit: (e) => events.push(e) });

    // Explanation: written section by section, with part headings once there is more than one part.
    expect(result.explanation).toContain("Summary. Key idea.");
    expect(result.explanation).toMatch(/Part 1 of \d/);

    // Questions: the grounded one is kept, the invented one is discarded.
    expect(result.questions?.length).toBeGreaterThanOrEqual(1);
    expect(result.questions?.every((q) => q.stem.startsWith("What does the cell membrane control"))).toBe(true);
    const sent = events.filter((e) => e.type === "questions");
    expect(sent.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(sent)).not.toContain("explanation");

    // The online provider failed once and was then left alone for the rest of the run.
    expect(calls.filter((c) => ONLINE.test(c.url))).toHaveLength(1);
    expect(events.some((e) => e.type === "note" && /online model/i.test(String(e.text)))).toBe(true);
    expect(events.at(-1)).toMatchObject({ type: "done", source: "ollama" });
  });

  it("only does what was asked", async () => {
    stubNetwork();
    const explainOnly = await runMaterialTask({ title: "Cells", text: DOC, task: "explain", providers: withKey(), emit: () => {} });
    expect(explainOnly.explanation).toBeTruthy();
    expect(explainOnly.questions).toBeUndefined();

    const questionsOnly = await runMaterialTask({ title: "Cells", text: DOC, task: "questions", providers: withKey(), emit: () => {} });
    expect(questionsOnly.questions?.length).toBeGreaterThanOrEqual(1);
    expect(questionsOnly.explanation).toBeUndefined();
  });

  it("says plainly when there is no model at all", async () => {
    const events: { type: string; message?: string }[] = [];
    const result = await runMaterialTask({ title: "Cells", text: DOC, task: "both", providers: [], emit: (e) => events.push(e) });
    expect(result).toEqual({});
    expect(events.at(-1)).toMatchObject({ type: "error" });
    expect(events.at(-1)?.message).toMatch(/Ollama/);
  });

  it("tells the student when long material was only partly read", async () => {
    stubNetwork();
    const long = Array.from({ length: 80 }, (_, i) => `Paragraph ${i}. ${"word ".repeat(80)}`).join("\n\n");
    const events: { type: string; truncated?: boolean }[] = [];
    await runMaterialTask({ title: "Long", text: long, task: "explain", providers: withKey(), emit: (e) => events.push(e) });
    expect(events[0]).toMatchObject({ type: "start", truncated: true });
  });
});
