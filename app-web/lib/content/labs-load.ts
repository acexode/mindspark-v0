import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { labSchema, type Lab } from "./lab-schema";

export interface LabLoad {
  labs: Lab[];
  errors: Array<{ file: string; message: string }>;
}

/**
 * Reads `content/labs/<subject-slug>/<lab-slug>.json`. The folder must match the subject id's slug and the file
 * name the lab id's slug, so a lab is always where its id says. Bad files are collected as errors, never thrown.
 */
export function loadLabs(contentRoot: string): LabLoad {
  const root = path.join(contentRoot, "labs");
  const result: LabLoad = { labs: [], errors: [] };
  if (!existsSync(root)) return result;
  const rel = (file: string) => path.relative(contentRoot, file);

  for (const folder of readdirSync(root).sort()) {
    const dir = path.join(root, folder);
    if (!statSync(dir).isDirectory()) continue;
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
      const file = path.join(dir, name);
      let raw: unknown;
      try {
        raw = JSON.parse(readFileSync(file, "utf-8"));
      } catch (error) {
        result.errors.push({ file: rel(file), message: `Invalid JSON: ${(error as Error).message}` });
        continue;
      }
      const parsed = labSchema.safeParse(raw);
      if (!parsed.success) {
        result.errors.push({ file: rel(file), message: parsed.error.issues.map((i) => `${i.path.join(".") || "root"}: ${i.message}`).join("; ") });
        continue;
      }
      const lab = parsed.data;
      const expectedFolder = lab.subjectId.split(".").pop();
      const expectedName = `${lab.id.split(".").pop()}.json`;
      if (folder !== expectedFolder || name !== expectedName) {
        result.errors.push({ file: rel(file), message: `A lab with id ${lab.id} belongs at labs/${expectedFolder}/${expectedName}` });
        continue;
      }
      result.labs.push(lab);
    }
  }
  return result;
}
