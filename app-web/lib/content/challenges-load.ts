import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { CHALLENGE_LEVELS, challengeSchema, type Challenge } from "./challenge-schema";

export interface ChallengeLoad {
  challenges: Challenge[];
  errors: Array<{ file: string; message: string }>;
}

/**
 * Reads `content/challenges/<level>/<slug>.json`. The folder must be the challenge's level and the file name its
 * slug, so a challenge is always where its id says. Bad files are collected as errors, never thrown.
 */
export function loadChallenges(contentRoot: string): ChallengeLoad {
  const root = path.join(contentRoot, "challenges");
  const result: ChallengeLoad = { challenges: [], errors: [] };
  if (!existsSync(root)) return result;
  const rel = (file: string) => path.relative(contentRoot, file);

  for (const folder of readdirSync(root).sort()) {
    const dir = path.join(root, folder);
    if (!statSync(dir).isDirectory()) continue;
    if (!(CHALLENGE_LEVELS as readonly string[]).includes(folder)) {
      result.errors.push({ file: rel(dir), message: `Challenge folders are ${CHALLENGE_LEVELS.join(" and ")}` });
      continue;
    }
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
      const file = path.join(dir, name);
      let raw: unknown;
      try {
        raw = JSON.parse(readFileSync(file, "utf-8"));
      } catch (error) {
        result.errors.push({ file: rel(file), message: `Invalid JSON: ${(error as Error).message}` });
        continue;
      }
      const parsed = challengeSchema.safeParse(raw);
      if (!parsed.success) {
        result.errors.push({ file: rel(file), message: parsed.error.issues.map((i) => `${i.path.join(".") || "root"}: ${i.message}`).join("; ") });
        continue;
      }
      const challenge = parsed.data;
      const expectedName = `${challenge.id.split(".").pop()}.json`;
      if (folder !== challenge.level || name !== expectedName) {
        result.errors.push({ file: rel(file), message: `A challenge with id ${challenge.id} belongs at challenges/${challenge.level}/${expectedName}` });
        continue;
      }
      result.challenges.push(challenge);
    }
  }
  return result;
}
