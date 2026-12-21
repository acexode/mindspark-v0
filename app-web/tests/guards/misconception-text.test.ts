import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function sourceFiles(dir: string): string[] {
  if (!existsSync(path.join(ROOT, dir))) return [];
  return readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const rel = path.join(dir, name);
    if (statSync(path.join(ROOT, rel)).isDirectory()) return sourceFiles(rel);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [rel] : [];
  });
}

/** Every catalogue's words: they are content, so they live in `misconceptions.json` and nowhere in source. */
function catalogueTexts(): string[] {
  const subjects = path.join(ROOT, "content", "subjects");
  return readdirSync(subjects).flatMap((subject) => {
    const file = path.join(subjects, subject, "misconceptions.json");
    if (!existsSync(file)) return [];
    const { misconceptions } = JSON.parse(readFileSync(file, "utf-8")) as { misconceptions: Array<{ description: string; studentWording: string }> };
    return misconceptions.flatMap((m) => [m.description, m.studentWording]);
  });
}

describe("misconception text stays in content", () => {
  it("no catalogue description or student wording is copied into app source", () => {
    const texts = catalogueTexts();
    expect(texts.length).toBeGreaterThan(0);
    const offenders = ["app", "components", "features", "lib"].flatMap(sourceFiles).flatMap((file) => {
      const source = readFileSync(path.join(ROOT, file), "utf-8");
      return texts.filter((text) => source.includes(text)).map((text) => `${file}: ${text.slice(0, 40)}…`);
    });
    expect(offenders).toEqual([]);
  });
});
