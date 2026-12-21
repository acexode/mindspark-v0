import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { TutorContext } from "@/lib/domain/tutor/fallback";

const scratchDir = () => mkdtempSync(path.join(tmpdir(), "mindspark-tutor-"));

vi.mock("server-only", () => ({}));
const { generateTutorTurn, streamTutorTurn } = await import("./tutor");

/**
 * The laptop has no internet. Anything that is not the local Ollama server fails the way a real offline machine does
 * (DNS cannot resolve), and Ollama answers on localhost. A student who saved their own online key must still get the
 * local model, because the online provider is tried first and then given up on.
 */
const ONLINE_HOST = /groq\.com|openai\.com/;
const OLLAMA = /localhost:11434|127\.0\.0\.1:11434/;

const calls: string[] = [];

function offlineError(): Error {
  const error = new TypeError("fetch failed");
  (error as { cause?: unknown }).cause = Object.assign(new Error("getaddrinfo ENOTFOUND api.groq.com"), { code: "ENOTFOUND" });
  return error;
}

const completion = (content: string) =>
  new Response(
    JSON.stringify({
      id: "chatcmpl-local",
      object: "chat.completion",
      created: 0,
      model: "llama3.2:3b",
      choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );

function streamed(content: string) {
  const chunk = (delta: object, finish: string | null) =>
    `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 0, model: "llama3.2:3b", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
  const body = chunk({ role: "assistant", content }, null) + chunk({}, "stop") + "data: [DONE]\n\n";
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
}

function stubNetwork({ ollamaUp }: { ollamaUp: boolean }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      calls.push(url);
      if (ONLINE_HOST.test(url)) throw offlineError();
      if (OLLAMA.test(url)) {
        if (!ollamaUp) throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
        const wantsStream = typeof init?.body === "string" && init.body.includes('"stream":true');
        return wantsStream ? streamed("Local model answer.") : completion("Local model answer.");
      }
      throw new Error(`unexpected request to ${url}`);
    }),
  );
}

const context: TutorContext = {
  ageBand: "14-16",
  educationLevel: "secondary",
  subjectName: "Biology",
  subtopicName: "Cell Structure and Functions",
  objectives: ["Describe the function of the cell membrane"],
  alternateExplanation: false,
  userMessage: "How does the cell membrane control what enters the cell?",
  // The student saved their own online key, so the online model is tried first.
  studentCloudKey: "gsk_student_key_abcdefghijklmnop",
  studentCloudModel: "llama-3.1-8b-instant",
};

async function readAll(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text;
    text += decoder.decode(value, { stream: true });
  }
}

beforeEach(() => {
  calls.length = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("tutor with no internet", () => {
  it("answers from the local model, after the online one fails (generate)", async () => {
    stubNetwork({ ollamaUp: true });
    const reply = await generateTutorTurn(context);

    expect(reply.source).toBe("ollama");
    expect(reply.response).toBe("Local model answer.");
    // The online provider really was tried first, and Ollama second.
    expect(calls.findIndex((u) => ONLINE_HOST.test(u))).toBeLessThan(calls.findIndex((u) => OLLAMA.test(u)));
    // The student is told why the online model was skipped, in plain words.
    expect(reply.note).toMatch(/online model/i);
    expect(reply.note).toMatch(/could not be reached/i);
  });

  it("streams from the local model, after the online one fails (stream)", async () => {
    stubNetwork({ ollamaUp: true });
    const result = await streamTutorTurn(context);

    expect(result.source).toBe("ollama");
    expect(await readAll(result.stream)).toContain("Local model answer.");
    expect(result.note).toMatch(/could not be reached/i);
  });

  it("uses the local model straight away for a student with no online key", async () => {
    stubNetwork({ ollamaUp: true });
    const reply = await generateTutorTurn({ ...context, studentCloudKey: undefined, studentCloudModel: undefined });

    expect(reply.source).toBe("ollama");
    expect(calls.some((u) => ONLINE_HOST.test(u))).toBe(false);
  });

  it("falls back to the built-in guidance only when the local model is down too", async () => {
    stubNetwork({ ollamaUp: false });
    const reply = await generateTutorTurn(context);

    expect(reply.source).toBe("fallback");
    expect(reply.response.length).toBeGreaterThan(0);
  });
});

describe("dialogue skills with no model", () => {
  const offline = { ...context, studentCloudKey: undefined, studentCloudModel: undefined, userMessage: undefined };

  it("runs Socrates from the objectives and reports it, with the skill's prompt version", async () => {
    stubNetwork({ ollamaUp: false });
    const { dialogueSkill, toTutorSkill } = await import("@/lib/domain/skills/dialogue");
    const result = await streamTutorTurn({ ...offline, skill: toTutorSkill(dialogueSkill("socrates")!), skillTurn: 0 });

    expect(result.source).toBe("fallback");
    expect(result.skillState).toBe("plan");
    expect(result.promptVersion).toMatch(/\+socrates-v1$/);
    expect(await readAll(result.stream)).toMatch(/what do you already know about Cell Structure and Functions\?$/);
  });

  it("says plainly that an analogy needs a model rather than faking one", async () => {
    stubNetwork({ ollamaUp: false });
    const { dialogueSkill, toTutorSkill } = await import("@/lib/domain/skills/dialogue");
    const result = await streamTutorTurn({ ...offline, skill: toTutorSkill(dialogueSkill("analogy")!) });

    expect(result.skillState).toBe("needs-model");
  });

  it("uses the model when it is there, with no offline state", async () => {
    stubNetwork({ ollamaUp: true });
    const { dialogueSkill, toTutorSkill } = await import("@/lib/domain/skills/dialogue");
    const result = await streamTutorTurn({ ...offline, skill: toTutorSkill(dialogueSkill("socrates")!) });

    expect(result.source).toBe("ollama");
    expect(result.skillState).toBeUndefined();
  });
});

describe("tutor notes when a later model answers", () => {
  function stubLaptopDownOnlineUp() {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input instanceof Request ? input.url : input);
        calls.push(url);
        if (OLLAMA.test(url)) throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
        if (/openai\.com/.test(url)) {
          const wantsStream = typeof init?.body === "string" && init.body.includes('"stream":true');
          return wantsStream ? streamed("Online answer.") : completion("Online answer.");
        }
        throw new Error(`unexpected request to ${url}`);
      }),
    );
  }
  const hosted: TutorContext = { ...context, studentCloudKey: undefined, studentCloudModel: undefined };

  it("does not tell the student the laptop model is missing when the online model answered (generate)", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-not-real");
    vi.stubEnv("MINDSPARK_DATA_DIR", scratchDir()); // the operator's model is metered: keep its usage out of .dev-data
    stubLaptopDownOnlineUp();
    const reply = await generateTutorTurn(hosted);
    vi.unstubAllEnvs();

    expect(reply.source).toBe("ai");
    expect(reply.note).toBeUndefined();
  });

  it("does not tell the student the laptop model is missing when the online model answered (stream)", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-not-real");
    vi.stubEnv("MINDSPARK_DATA_DIR", scratchDir()); // the operator's model is metered: keep its usage out of .dev-data
    stubLaptopDownOnlineUp();
    const result = await streamTutorTurn(hosted);
    const text = await readAll(result.stream); // usage is recorded when the stream ends, so read it first
    vi.unstubAllEnvs();

    expect(result.source).toBe("ai");
    expect(text).toContain("Online answer.");
    expect(result.note).toBeUndefined();
  });
});
