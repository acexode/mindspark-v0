import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { providerOrder, tutorProviders } = await import("./providers");

const cloud = { CLOUD_AI_BASE_URL: "https://api.example.com/v1/", CLOUD_AI_API_KEY: "k", CLOUD_AI_MODEL: "m" };

describe("tutorProviders", () => {
  it("keeps the old behaviour by default: ollama, plus OpenAI when a key is set", () => {
    expect(tutorProviders({}).map((p) => p.name)).toEqual(["ollama"]);
    expect(tutorProviders({ OPENAI_API_KEY: "sk" }).map((p) => p.name)).toEqual(["ollama", "ai"]);
  });
  it("adds the cloud provider only when all three settings are present", () => {
    expect(tutorProviders({ CLOUD_AI_BASE_URL: "https://x/v1", CLOUD_AI_MODEL: "m" }).map((p) => p.name)).toEqual(["ollama"]);
    expect(tutorProviders(cloud).map((p) => p.name)).toEqual(["ollama", "cloud"]);
  });
  it("honours TUTOR_PROVIDER_ORDER and skips unconfigured or unknown names", () => {
    expect(tutorProviders({ ...cloud, TUTOR_PROVIDER_ORDER: "cloud,ollama" }).map((p) => p.name)).toEqual(["cloud", "ollama"]);
    expect(tutorProviders({ TUTOR_PROVIDER_ORDER: "cloud,ollama,bogus" }).map((p) => p.name)).toEqual(["ollama"]);
    expect(providerOrder({ TUTOR_PROVIDER_ORDER: "nonsense" })).toEqual(["ollama", "cloud", "ai"]);
  });
});

describe("model tiers on the operator's OpenAI key", () => {
  const openai = (env: Record<string, string>, tier?: "reply" | "helper" | "careful") => tutorProviders(env, undefined, undefined, tier).find((p) => p.name === "ai")?.modelId;
  it("gives tutor replies the stronger model and everything else the helper model", () => {
    expect(openai({ OPENAI_API_KEY: "sk" }, "reply")).toBe("gpt-4o");
    expect(openai({ OPENAI_API_KEY: "sk" }, "helper")).toBe("gpt-4o-mini");
    expect(openai({ OPENAI_API_KEY: "sk" }, "careful")).toBe("gpt-5.6-luna");
    // OPENAI_DRAWING_MODEL was this tier's first name and still works.
    expect(openai({ OPENAI_API_KEY: "sk", OPENAI_DRAWING_MODEL: "gpt-7" }, "careful")).toBe("gpt-7");
    expect(openai({ OPENAI_API_KEY: "sk", OPENAI_DRAWING_MODEL: "gpt-7", OPENAI_CAREFUL_MODEL: "gpt-8" }, "careful")).toBe("gpt-8");
    expect(openai({ OPENAI_API_KEY: "sk" })).toBe("gpt-4o-mini");
  });
  it("lets the operator choose each model", () => {
    const env = { OPENAI_API_KEY: "sk", OPENAI_TUTOR_MODEL: "gpt-4.1", OPENAI_HELPER_MODEL: "gpt-4.1-nano" };
    expect(openai(env, "reply")).toBe("gpt-4.1");
    expect(openai(env, "helper")).toBe("gpt-4.1-nano");
  });
});

describe("a student's own key", () => {
  it("enables the cloud provider with Groq defaults and puts it first", () => {
    expect(tutorProviders({}, "gsk_student_key_1234567890").map((p) => p.name)).toEqual(["cloud", "ollama"]);
  });
  it("beats the machine-wide key and keeps an operator-set order", () => {
    expect(tutorProviders({ ...cloud, TUTOR_PROVIDER_ORDER: "ollama,cloud" }, "student_key_abcdefghij").map((p) => p.name)).toEqual(["ollama", "cloud"]);
  });
  it("changes nothing for a student without a key", () => {
    expect(tutorProviders({}, undefined).map((p) => p.name)).toEqual(["ollama"]);
  });
});
