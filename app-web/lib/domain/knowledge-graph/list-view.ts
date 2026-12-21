import { getRecord, type MasteryState } from "@/lib/domain/mastery/mastery";
import { inCourseOrder, nodeLabel, taughtByClass, type KnowledgeGraph } from "./graph";
import type { MapScope } from "./map-view";
import { isStuck } from "./root-causes";

/**
 * The same graph as an indented list, topic by topic: "Linear equations, 38%, needs Algebra basics".
 * It is the map's accessible alternative (what a screen reader gets) and the default on a narrow phone.
 */

export interface ListItem {
  id: string;
  name: string;
  state: MasteryState;
  score: number;
  started: boolean;
  stuck: boolean;
  /** What it builds on, each marked when the student's class has not been taught it yet. */
  needs: { id: string; label: string; laterInSchool: boolean }[];
  /** Needs come from course order, not listed prerequisites. */
  courseOrder: boolean;
  /** The whole line in words. */
  text: string;
}

export interface ListGroup {
  topicId: string;
  name: string;
  items: ListItem[];
}

export function buildListView(graph: KnowledgeGraph, scope: Omit<MapScope, "focusTopicId">): ListGroup[] {
  return scope.topics.map((topic) => ({
    topicId: topic.id,
    name: topic.name,
    items: topic.subtopicIds
      .filter((id) => graph.nodes.has(id))
      .map((id) => {
        const record = getRecord(scope.mastery, id);
        const courseOrder = inCourseOrder(graph, id);
        const needs = (graph.parents.get(id) ?? []).map((e) => ({
          id: e.from,
          label: nodeLabel(graph, e.from, scope.subjectId),
          laterInSchool: !taughtByClass(graph.nodes.get(e.from)!, scope.studentClass),
        }));
        const name = graph.nodes.get(id)!.name;
        return { id, name, state: record.state, score: record.score, started: record.evidenceCount > 0, stuck: isStuck(record), needs, courseOrder, text: lineText(name, record.evidenceCount > 0 ? record.score : null, needs, courseOrder) };
      }),
  }));
}

export function lineText(name: string, score: number | null, needs: ListItem["needs"], courseOrder: boolean): string {
  const parts = [name, score === null ? "not started" : `${score}%`];
  if (needs.length > 0) {
    const labels = needs.map((n) => (n.laterInSchool ? `${n.label} (later in school)` : n.label));
    parts.push(courseOrder ? `after ${joinAnd(labels)} in course order` : `needs ${joinAnd(labels)}`);
  }
  return parts.join(", ");
}

function joinAnd(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
