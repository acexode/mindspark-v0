import type { ContentIndex } from "./loader";
import type { Subject } from "./schema";

export interface PrerequisiteIssue {
  severity: "error" | "warning";
  scope: string;
  message: string;
}

type IndexView = Pick<ContentIndex, "subjects" | "subtopicById">;

/**
 * Prerequisite graph checks. A prerequisite may sit in another subject of the
 * same level (Physics motion needing Mathematics graphs), never across levels.
 * Cycles are errors: "learn A before B before A" cannot be advised.
 * Subtopics after the first in a topic with no prerequisites are a warning,
 * so coverage can be tracked without blocking content.
 */
export function validatePrerequisites(index: IndexView): PrerequisiteIssue[] {
  const issues: PrerequisiteIssue[] = [];

  for (const [id, { subtopic }] of index.subtopicById) {
    for (const prerequisite of subtopic.prerequisites) {
      if (index.subtopicById.has(prerequisite) && level(prerequisite) !== level(id)) {
        issues.push({ severity: "error", scope: id, message: `Prerequisite ${prerequisite} is at a different level` });
      }
    }
  }

  for (const cycle of findCycles(index)) {
    issues.push({ severity: "error", scope: cycle[0], message: `Prerequisite cycle: ${cycle.join(" → ")}` });
  }

  for (const subject of index.subjects) {
    const missing = prerequisiteCoverage(subject).missing;
    if (missing.length === 0) continue;
    const shown = missing.slice(0, 8).join(", ");
    issues.push({
      severity: "warning",
      scope: subject.id,
      message: `${missing.length} subtopic(s) after the first in their topic list no prerequisites: ${shown}${missing.length > 8 ? ", …" : ""}`,
    });
  }

  return issues;
}

export interface PrerequisiteCoverage {
  subtopics: number;
  withPrerequisites: number;
  /** Subtopics after the first in their topic (by order) with no prerequisites. */
  missing: string[];
}

export function prerequisiteCoverage(subject: Subject): PrerequisiteCoverage {
  const coverage: PrerequisiteCoverage = { subtopics: 0, withPrerequisites: 0, missing: [] };
  for (const topic of subject.topics) {
    const ordered = [...topic.subtopics].sort((a, b) => a.order - b.order);
    ordered.forEach((subtopic, position) => {
      coverage.subtopics += 1;
      if (subtopic.prerequisites.length > 0) coverage.withPrerequisites += 1;
      else if (position > 0) coverage.missing.push(subtopic.id);
    });
  }
  return coverage;
}

/** Each cycle once, as a path that returns to its start. */
export function findCycles(index: Pick<ContentIndex, "subtopicById">): string[][] {
  const state = new Map<string, "visiting" | "done">();
  const cycles: string[][] = [];
  const stack: string[] = [];

  const visit = (id: string) => {
    state.set(id, "visiting");
    stack.push(id);
    for (const next of index.subtopicById.get(id)?.subtopic.prerequisites ?? []) {
      // Unknown and self prerequisites are reported by validateContent.
      if (next === id || !index.subtopicById.has(next)) continue;
      const seen = state.get(next);
      if (seen === "visiting") cycles.push([...stack.slice(stack.indexOf(next)), next]);
      else if (!seen) visit(next);
    }
    stack.pop();
    state.set(id, "done");
  };

  for (const id of index.subtopicById.keys()) if (!state.has(id)) visit(id);
  return cycles;
}

function level(id: string): string {
  return id.split(".")[0] ?? "";
}
