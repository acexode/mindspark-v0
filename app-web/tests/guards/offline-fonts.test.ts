import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

/**
 * Saved topics come without three of KaTeX's fonts (NOT_NEEDED in public/offline-worker.js), because nothing we write
 * uses them. If something now does, take that font off the list there and out of the pattern here.
 */
const STYLES = /\\(?:math|text)(?:bold|it)?(?:frak|scr|sf(?:it)?)\b|\\(?:frak|sf)\b/;

it("no content uses a maths style whose font is not kept for offline study", () => {
  const root = path.join(process.cwd(), "content");
  const using = readdirSync(root, { recursive: true, encoding: "utf-8" }).filter((file) => file.endsWith(".json") && STYLES.test(readFileSync(path.join(root, file), "utf-8")));
  expect(using).toEqual([]);
  expect(STYLES.test(String.raw`"$\\mathfrak{g}$"`)).toBe(true);
});
