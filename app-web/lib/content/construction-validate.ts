import { checkConstruction } from "@/lib/domain/board/geometry/check";
import { isPointKind, type GeoKind } from "@/lib/domain/board/geometry/types";
import type { Construction, ConstructionTool } from "./construction-schema";
import { proseLatexIssues } from "./latex-check";
import type { ContentIndex } from "./loader";

/** The tool that makes each kind of object; points and crossings need none. */
export const TOOL_FOR: Partial<Record<GeoKind, ConstructionTool>> = {
  segment: "segment",
  ray: "ray",
  line: "line",
  arc: "compass",
  circle: "circle",
  mid: "mid",
  perp: "perp",
  parallel: "parallel",
};

export function validateConstructions(index: ContentIndex): Array<{ scope: string; message: string }> {
  return [...index.constructionById.values()].flatMap((task) =>
    constructionIssues(task, (id) => index.subtopicById.get(id)?.subject.id ?? null).map((message) => ({ scope: task.id, message })),
  );
}

/** The solution must use only the allowed tools and pass the checker; the names in the goal must exist. */
export function constructionIssues(task: Construction, subjectOf: (subtopicId: string) => string | null): string[] {
  const messages: string[] = [];
  for (const id of [task.subtopicId, ...task.alsoOn]) if (subjectOf(id) !== task.subjectId) messages.push(`Subtopic ${id} is not in ${task.subjectId}`);

  for (const o of task.start) if (!o.given) messages.push(`start: ${o.id} must be marked "given"`);
  const startIds = task.start.map((o) => o.id);
  const added = task.solution.slice(task.start.length);
  if (JSON.stringify(task.solution.slice(0, task.start.length)) !== JSON.stringify(task.start)) messages.push("solution: must begin with the starting drawing, unchanged");
  for (const o of added) {
    if (o.given) messages.push(`solution: ${o.id} is the student's, not given`);
    const tool = TOOL_FOR[o.k];
    if (tool && !task.tools.includes(tool)) messages.push(`solution: ${o.id} needs the ${tool} tool, which the task does not allow`);
  }

  const names = new Set(startIds);
  for (const target of task.goal) {
    if (names.has(target.as)) messages.push(`goal: the name "${target.as}" is already used`);
    names.add(target.as);
    for (const fact of target.must) for (const arg of fact.args) if (!names.has(arg)) messages.push(`goal: ${target.as}: nothing is called "${arg}"`);
  }

  const shown = task.steps.flatMap((s) => s.adds);
  const addedIds = added.map((o) => o.id);
  for (const id of shown) if (!addedIds.includes(id)) messages.push(`steps: "${id}" is not something the solution adds`);
  for (const o of added) if (!isPointKind(o) && !shown.includes(o.id)) messages.push(`steps: no step shows ${o.id}`);

  if (messages.length === 0) {
    const result = checkConstruction(task.solution, task.goal);
    if (result.status !== "done") messages.push(`solution: does not pass its own check (${result.status}: ${result.targets.map((t) => t.say ?? t.state).join("; ")})`);
    if (checkConstruction(task.start, task.goal).status !== "empty") messages.push("start: is already a solution");
  }

  const prose: Array<[string, string]> = [
    ["title", task.title],
    ["summary", task.summary],
    ["brief", task.brief],
    ["why", task.why],
    ["examTip", task.examTip],
    ...task.steps.map((s, i): [string, string] => [`step ${i + 1}`, s.text]),
    ...task.goal.flatMap((t) => [[`goal ${t.as}`, t.what] as [string, string], ...t.must.map((m): [string, string] => [`goal ${t.as} ${m.rel}`, m.missing])]),
  ];
  for (const [where, text] of prose) messages.push(...proseLatexIssues(where, text));
  return messages;
}
