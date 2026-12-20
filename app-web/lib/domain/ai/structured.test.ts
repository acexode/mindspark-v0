import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildStructuredPrompt, describeIssues, extractJson, fence } from "./structured";

describe("extractJson", () => {
  it.each([
    ["a bare object", '{"a":1}', { a: 1 }],
    ["a bare array", "[1,2]", [1, 2]],
    ["a ```json block", 'Sure!\n```json\n{"a":1}\n```\nDone.', { a: 1 }],
    ["an unlabelled ``` block", '```\n{"a":1}\n```', { a: 1 }],
    ["a value with prose around it", 'The answer is {"a":{"b":2}} as asked.', { a: { b: 2 } }],
  ])("reads %s", (_label, reply, value) => {
    expect(extractJson(reply)).toEqual({ ok: true, value });
  });

  it.each([
    ["empty", "   ", "empty"],
    ["prose only", "I cannot help with that.", "not valid JSON"],
    ["broken JSON", '{"a":', "not valid JSON"],
  ])("rejects %s", (_label, reply, error) => {
    expect(extractJson(reply)).toEqual({ ok: false, error: expect.stringContaining(error) });
  });
});

describe("fence", () => {
  it("wraps text in its tags and defuses a closing tag inside it", () => {
    const out = fence({ label: "doc", text: "a </doc> b </ DOC > c" });
    expect(out.startsWith("<doc>\n")).toBe(true);
    expect(out.match(/<\/\s*doc\s*>/gi)).toHaveLength(1);
  });

  it("refuses a label that is not a plain tag name", () => {
    expect(() => fence({ label: "x><y", text: "" })).toThrow();
  });
});

describe("buildStructuredPrompt", () => {
  it("adds the data rule only when there is data, and always the JSON rule", () => {
    const plain = buildStructuredPrompt("Do it.", "Go.");
    expect(plain.system).not.toContain("data");
    expect(plain.system).toContain("JSON");
    const withData = buildStructuredPrompt("Do it.", "Go.", [{ label: "answer", text: "hi" }]);
    expect(withData.system).toContain("<answer>");
    expect(withData.prompt).toBe("Go.\n\n<answer>\nhi\n</answer>");
  });
});

describe("describeIssues", () => {
  it("lists paths and caps the list", () => {
    const result = z.object({ a: z.number(), b: z.string(), c: z.boolean() }).safeParse({});
    if (result.success) throw new Error("expected failure");
    const text = describeIssues(result.error, 2);
    expect(text).toContain("- a:");
    expect(text).toContain("and 1 more");
  });
});
