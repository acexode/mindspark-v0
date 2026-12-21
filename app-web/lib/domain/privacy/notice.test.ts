import { describe, expect, it } from "vitest";
import { getPrivacyNotice } from "@/lib/content/legal";
import { cloudProviderName, fillNotice, listNames, onlineModelsFrom } from "./notice";

const notice = getPrivacyNotice();
const text = (filled: ReturnType<typeof fillNotice>) =>
  [filled.lede, ...filled.summary, ...filled.sections.flatMap((s) => [...(s.body ?? []), ...(s.items ?? [])]), filled.contactLine].join("\n");

describe("the privacy notice", () => {
  it("loads, is marked for legal review, and covers what the brief requires", () => {
    expect(notice.legalReview).toBe("pending"); // flip only after a lawyer has read it (docs/hosting-checklist.md)
    const ids = notice.sections.map((s) => s.id);
    for (const id of ["what-we-keep", "why", "never", "ai", "where", "how-long", "your-choices", "parents"]) expect(ids).toContain(id);
  });

  it("states this deployment's settings, and plain fallbacks when they are not set", () => {
    const unset = text(fillNotice(notice, { dataRegion: null, contact: null, onlineModels: [] }));
    expect(unset).toContain("on servers chosen by the school or operator");
    expect(unset).toContain("ask the school that gave you Mindspark");
    expect(unset).toContain("no online model is switched on");
    expect(unset).not.toMatch(/\{\{/);

    const set = fillNotice(notice, { dataRegion: "Frankfurt, Germany", contact: "privacy@school.example", onlineModels: ["OpenAI"] });
    expect(text(set)).toContain("in Frankfurt, Germany");
    expect(text(set)).toContain("write to privacy@school.example");
    expect(text(set)).toContain("that company is OpenAI");
    expect(set.contactParts).toEqual({ before: "Write to ", contact: "privacy@school.example", after: "." });
  });

  it("names the operator's online models from the environment, never the keys", () => {
    expect(onlineModelsFrom({})).toEqual([]);
    expect(onlineModelsFrom({ OPENAI_API_KEY: "sk-x" })).toEqual(["OpenAI"]);
    expect(onlineModelsFrom({ OPENAI_API_KEY: "sk-x", CLOUD_AI_BASE_URL: "https://api.groq.com/openai/v1", CLOUD_AI_API_KEY: "k", CLOUD_AI_MODEL: "m" })).toEqual(["OpenAI", "Groq"]);
    expect(cloudProviderName("https://models.example.org/v1")).toBe("models.example.org");
    expect(listNames(["OpenAI", "Groq", "Google"])).toBe("OpenAI, Groq and Google");
  });
});
