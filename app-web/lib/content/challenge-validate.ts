import { existsSync } from "node:fs";
import path from "node:path";
import type { Challenge } from "./challenge-schema";
import type { ContentIndex } from "./loader";
import { proseLatexIssues } from "./latex-check";
import { expectedValue } from "@/lib/domain/challenges/numeric";
import { unitFamily } from "@/lib/domain/challenges/units";

const PUBLIC_DIR = path.join(process.cwd(), "public");

export interface ChallengeIssue {
  scope: string;
  message: string;
}

/**
 * Checks that need the whole index or the disk: every concept is a real subtopic at the challenge's level, slugs
 * are unique across levels (the route is `/challenges/<slug>`), the picture exists, offered units are of the
 * answer's family, rounding steps make sense, and every piece of maths renders.
 */
export function validateChallenges(index: ContentIndex): ChallengeIssue[] {
  const issues: ChallengeIssue[] = [];
  const slugs = new Map<string, string>();
  for (const challenge of index.challengeById.values()) {
    const slug = challenge.id.split(".").pop() ?? challenge.id;
    const other = slugs.get(slug);
    if (other) issues.push({ scope: challenge.id, message: `Slug "${slug}" is also used by ${other}; challenge slugs must be unique across levels` });
    slugs.set(slug, challenge.id);
    const exists = (file: string) => existsSync(path.join(PUBLIC_DIR, file));
    for (const message of challengeIssues(challenge, (id) => index.subtopicById.has(id), exists)) issues.push({ scope: challenge.id, message });
  }
  return issues;
}

/** Problems with one challenge, given which subtopics exist and which public files exist. */
export function challengeIssues(challenge: Challenge, subtopicExists: (id: string) => boolean, publicFileExists: (src: string) => boolean): string[] {
  const messages: string[] = [];
  const image = challenge.scenario.image;
  if (image && !publicFileExists(image.src)) messages.push(`scenario.image: file not found: public${image.src}`);

  for (const stage of challenge.stages) {
    for (const id of stage.conceptIds) {
      if (!subtopicExists(id)) messages.push(`${stage.id}: unknown subtopic ${id}`);
      else if (!id.startsWith(`${challenge.level}.`)) messages.push(`${stage.id}: subtopic ${id} is not at level ${challenge.level}`);
    }
    if (stage.kind === "numeric") {
      if (!Number.isFinite(expectedValue(stage))) messages.push(`${stage.id}: the answer is not a number`);
      for (const unit of stage.units ?? []) {
        if (unitFamily(unit) !== unitFamily(stage.unit)) messages.push(`${stage.id}: unit ${unit} does not measure the same thing as ${stage.unit}`);
      }
      if (stage.rounding && stage.rounding.step > Math.abs(stage.answer) && stage.answer !== 0) messages.push(`${stage.id}: rounding step is larger than the answer`);
      if (stage.unit === "count" && !stage.noun) messages.push(`${stage.id}: a count needs a noun ("cartons")`);
    }
  }

  for (const [where, text] of proseOf(challenge)) messages.push(...proseLatexIssues(where, text));
  return messages;
}

function proseOf(c: Challenge): Array<[string, string]> {
  const out: Array<[string, string]> = [
    ["title", c.title],
    ["summary", c.summary],
    ["scenario.setting", c.scenario.setting],
    ...c.scenario.facts.map((f): [string, string] => [`fact ${f.id}`, f.label]),
    ...c.scenario.tables.flatMap((t, i): Array<[string, string]> => [
      [`table ${i + 1} title`, t.title],
      ...t.columns.map((col, j): [string, string] => [`table ${i + 1} column ${j + 1}`, col]),
      ...t.rows.flatMap((row, r) => row.filter((cell): cell is string => typeof cell === "string").map((cell): [string, string] => [`table ${i + 1} row ${r + 1}`, cell])),
    ]),
    ["explain.prompt", c.explain.prompt],
    ...c.explain.keyPoints.map((p): [string, string] => [`explain ${p.id}`, p.text]),
  ];
  for (const s of c.stages) {
    out.push([`${s.id} prompt`, s.prompt], [`${s.id} solution`, s.solution], ...s.hints.map((h, i): [string, string] => [`${s.id} hint ${i + 1}`, h]));
    if (s.kind === "mcq") out.push(...s.options.map((o): [string, string] => [`${s.id} option ${o.id}`, o.text]));
    if (s.kind === "order") out.push(...s.items.map((o): [string, string] => [`${s.id} item ${o.id}`, o.text]));
    if (s.kind === "short") out.push([`${s.id} model answer`, s.modelAnswer], ...s.points.map((p): [string, string] => [`${s.id} ${p.id}`, p.text]));
    if (s.kind === "choice") {
      out.push(...s.options.flatMap((o): Array<[string, string]> => [[`${s.id} option ${o.id}`, o.text], [`${s.id} option ${o.id} feedback`, o.feedback]]));
      out.push(...s.reasons.map((r): [string, string] => [`${s.id} ${r.id}`, r.text]));
    }
    if (s.kind === "numeric" && s.rounding) out.push([`${s.id} rounding`, s.rounding.why]);
  }
  return out;
}
