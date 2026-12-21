/**
 * The same generic checks as pilot-content.test.ts, for every secondary Physics lesson that has key points.
 * (pilot-content.test.ts scans Mathematics only.)
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lessonSchema } from "@/lib/content/schema";
import { quickCheck } from "./quick-check";
import { applyErrors } from "./result";
import { buildSpec, lessonText } from "./spec";
const TOPICS = path.join(process.cwd(), "content", "subjects", "physics", "topics");
function lessonFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...lessonFiles(full));
    else if (entry.name.endsWith(".lesson.json")) out.push(full);
  }
  return out;
}

const WRITTEN = lessonFiles(TOPICS)
  .map((file) => ({ file, lesson: lessonSchema.parse(JSON.parse(readFileSync(file, "utf8"))) }))
  .filter(({ lesson }) => lesson.teachBack);

describe.each(WRITTEN.map(({ file, lesson }) => ({ name: path.relative(TOPICS, file), lesson })))("teach-back key points: $name", ({ lesson }) => {
  const built = buildSpec({ id: lesson.subtopicId, name: lesson.title, objectives: [] }, lesson, "a JSS1 student", false)!;

  it("reads its own key points back at 100% with no error flagged", () => {
    const answer = built.points.map((p) => p.text).join(" ");
    const m = applyErrors(quickCheck(built, answer));
    expect(m.points.filter((p) => p.status !== "covered").map((p) => p.id)).toEqual([]);
    expect(m.incorrect).toEqual([]);
  });

  it("never flags the lesson's own wording as an error", () => {
    expect(quickCheck(built, lessonText(lesson)).incorrect).toEqual([]);
  });

  it("never flags its own corrections or follow-up questions as errors", () => {
    const corrections = built.errors.map((e) => e.correction).join(" ");
    const asks = built.points.map((p) => p.ask ?? "").join(" ");
    expect(quickCheck(built, `${corrections} ${asks}`).incorrect).toEqual([]);
  });
});
