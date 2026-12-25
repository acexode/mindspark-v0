import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * A power typed as `x^2` outside maths markup shows to students as a caret. Write it as `$x^{2}$`, or put code
 * (where `^` means something else) in backticks.
 */
const ROOT = path.join(process.cwd(), "content", "subjects");

/** Fields that are already bare LaTeX, or are matched against what a student types and never shown. */
const NOT_PROSE = new Set(["latex", "math", "accept", "detect", "provenance"]);

const MARKED = /```[\s\S]*?```|`[^`]*`|\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$]+\$/g;

function jsonFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return jsonFiles(full);
    return name.endsWith(".json") ? [full] : [];
  });
}

/** What a written question's answer is marked against: typed maths, turned into proper maths before anyone sees it. */
const TYPED = new Set(["value", "values"]);

function plainPowers(value: unknown, at = "", examples = false): string[] {
  if (typeof value === "string") return /\^/.test(value.replace(MARKED, " ")) ? [`${at}: ${value}`] : [];
  if (Array.isArray(value)) return value.flatMap((item, i) => plainPowers(item, `${at}[${i}]`, examples));
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => {
    // A worked example's `answer` is its last line of maths.
    if (NOT_PROSE.has(key) || (examples && key === "answer")) return [];
    if (TYPED.has(key) && /\.papers\.json\b.*\.answer$/.test(at)) return [];
    return plainPowers(child, `${at}.${key}`, examples);
  });
}

describe("powers are written as maths", () => {
  it("finds a caret power outside maths markup", () => {
    expect(plainPowers({ stem: "Factorise x^2 - 9" })).toHaveLength(1);
    expect(plainPowers({ stem: "Factorise $x^{2} - 9$", latex: "x^2", options: [{ text: "`a ^ b`" }] })).toEqual([]);
  });

  it("has none in any subject", () => {
    const found = jsonFiles(ROOT).flatMap((file) =>
      plainPowers(JSON.parse(readFileSync(file, "utf8")), path.relative(ROOT, file), file.endsWith(".examples.json")),
    );
    expect(found).toEqual([]);
  });
});
