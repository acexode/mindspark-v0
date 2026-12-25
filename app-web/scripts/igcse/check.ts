/**
 * Checks IGCSE content quickly: `npx tsx scripts/igcse/check.ts [topic-slug]`. Everything content:validate says about it, and what
 * each lesson still lacks. Ends with 1 while there are errors.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { rightOptionStandsOut } from "@/lib/content/option-length";
import { marksOf } from "@/lib/content/paper-question-schema";
import { validateContent } from "@/lib/content/validate";

// KaTeX warns about naira signs in other subjects.
console.warn = () => undefined;
const SUBJECT = "sec.igcse-mathematics";
const topic = process.argv[2];
const scope = topic ? `${SUBJECT}.${topic}` : SUBJECT;
const place = topic ? `igcse-mathematics/topics/${topic}/` : "igcse-mathematics/";
const { issues, index } = validateContent();
const mine = issues.filter((i) => {
  const where = i.scope.replaceAll("\\", "/");
  // The catalogue names lessons still being written; it is checked once they all exist.
  return (where.startsWith(scope) && !where.includes(".mc.")) || where.includes(place);
});
for (const issue of mine) console.log(`${issue.severity.toUpperCase()} ${issue.scope}: ${issue.message}`);

const WANTED = { questions: 14, papers: 3, examples: 2 };
const lacking: string[] = [];
let marks = 0;
for (const t of index.subjectById.get(SUBJECT)?.topics ?? []) {
  if (topic && t.id !== scope) continue;
  for (const { id } of t.subtopics) {
    const lesson = index.lessonBySubtopicId.get(id);
    const questions = index.questionsBySubtopicId.get(id) ?? [];
    const papers = index.paperQuestionsBySubtopicId.get(id) ?? [];
    marks += papers.reduce((n, q) => n + marksOf(q), 0);
    const needs = [
      ...(lesson ? [] : ["lesson"]),
      ...(lesson && !lesson.teachBack ? ["teachBack"] : []),
      ...(questions.length < WANTED.questions ? [`questions ${questions.length}/${WANTED.questions}`] : []),
      ...(papers.length < WANTED.papers ? [`written questions ${papers.length}/${WANTED.papers}`] : []),
      ...((index.examplesBySubtopicId.get(id)?.length ?? 0) < WANTED.examples ? ["worked examples"] : []),
    ];
    if (needs.length > 0) lacking.push(`${id.slice(SUBJECT.length + 1)}: ${needs.join(", ")}`);
    for (const q of questions) {
      if (rightOptionStandsOut(q)) lacking.push(`${q.id}: the right option is the longest`);
      if (q.media && !existsSync(path.join(process.cwd(), "public", q.media.src))) lacking.push(`${q.id}: figure missing ${q.media.src}`);
    }
    for (const block of lesson?.blocks ?? []) if (block.type === "image" && !existsSync(path.join(process.cwd(), "public", block.src))) lacking.push(`${id}: figure missing ${block.src}`);
  }
  if (!index.revisionByTopicId.has(t.id)) lacking.push(`${t.id}: revision card`);
}
const errors = mine.filter((i) => i.severity === "error").length;
console.log(lacking.length > 0 ? `\nStill to do:\n${lacking.join("\n")}` : "\nNothing lacking.");
console.log(`\n${errors} errors, ${mine.length - errors} warnings, ${marks} marks of written questions`);
process.exitCode = errors > 0 ? 1 : 0;
