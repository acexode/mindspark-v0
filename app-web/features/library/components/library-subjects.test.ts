import { describe, expect, it } from "vitest";
import type { Subject } from "@/lib/content/schema";
import { summaryFor } from "./library-subjects";

const subject = { curricula: ["NERDC"], description: "Number, trigonometry, longitude and latitude for the Nigerian senior secondary curriculum, aligned to WAEC.", topics: [{ name: "Number Work" }, { name: "Measurement" }] } as unknown as Subject;

describe("summaryFor", () => {
  it("tells a junior student what their own class covers, and a senior what the subject does", () => {
    expect(summaryFor(subject, true)).toBe("Number Work; Measurement.");
    expect(summaryFor(subject, false)).toBe("Number, trigonometry, longitude and latitude.");
  });
});
