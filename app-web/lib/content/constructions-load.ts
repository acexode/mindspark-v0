import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { constructionSchema, type Construction } from "./construction-schema";

export interface ConstructionLoad {
  constructions: Construction[];
  errors: Array<{ file: string; message: string }>;
}

/** Reads `content/constructions/<subject>/<slug>.json`, in teaching order. Bad files are collected, never thrown. */
export function loadConstructions(contentRoot: string): ConstructionLoad {
  const root = path.join(contentRoot, "constructions");
  const result: ConstructionLoad = { constructions: [], errors: [] };
  if (!existsSync(root)) return result;

  for (const folder of readdirSync(root).sort()) {
    const dir = path.join(root, folder);
    if (!statSync(dir).isDirectory()) continue;
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
      const file = path.join(dir, name);
      const fail = (message: string) => result.errors.push({ file: path.relative(contentRoot, file), message });
      let raw: unknown;
      try {
        raw = JSON.parse(readFileSync(file, "utf-8"));
      } catch (error) {
        fail(`Invalid JSON: ${(error as Error).message}`);
        continue;
      }
      const parsed = constructionSchema.safeParse(raw);
      if (!parsed.success) {
        fail(parsed.error.issues.map((i) => `${i.path.join(".") || "root"}: ${i.message}`).join("; "));
        continue;
      }
      const task = parsed.data;
      const [, subject, , slug] = task.id.split(".");
      if (folder !== subject || name !== `${slug}.json` || !task.id.startsWith(`${task.subjectId}.`)) {
        fail(`A construction with id ${task.id} belongs at constructions/${subject}/${slug}.json, in subject ${task.subjectId}`);
        continue;
      }
      result.constructions.push(task);
    }
  }
  result.constructions.sort((a, b) => a.order - b.order);
  return result;
}
