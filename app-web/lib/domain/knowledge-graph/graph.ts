import type { EducationLevel, Subject } from "@/lib/content/schema";
import { classLadder } from "@/lib/domain/student/curriculum";
import { classLevelsForSubtopic } from "@/lib/content/class-visibility";

/**
 * The prerequisite graph for one education level: every subtopic is a node, every prerequisite an edge
 * from the subtopic that comes first to the one that needs it. Prerequisites may cross subjects at the
 * same level (Physics motion needing Mathematics graphs), never levels. Pure: built from subject trees.
 */

export interface GraphNode {
  id: string;
  name: string;
  topicId: string;
  topicName: string;
  /** Topic position in its subject, then subtopic position in its topic: curriculum order. */
  topicOrder: number;
  order: number;
  subjectId: string;
  subjectName: string;
  /** The classes it is taught in (the subtopic's own, else its topic's), and the topic's. */
  classLevels: string[];
  topicClassLevels: string[];
  /** Secondary content is shown by class; a university course is open whatever the year. */
  yearGated: boolean;
}

/**
 * `listed`: written in the subject's `subject.json`.
 * `course-order`: INFERRED, not written by anyone. A university course with no listed prerequisites gets
 * edges from its own order (each unit after the one before it), so a map and a root-cause search still
 * work. The UI says "in course order" for these and never claims a unit needs another.
 */
export type EdgeKind = "listed" | "course-order";

export interface GraphEdge {
  from: string;
  to: string;
  kind: EdgeKind;
}

export interface KnowledgeGraph {
  level: EducationLevel;
  nodes: Map<string, GraphNode>;
  /** Edges into a node: what it builds on. */
  parents: Map<string, GraphEdge[]>;
  /** Edges out of a node: what builds on it. */
  children: Map<string, GraphEdge[]>;
  /** Subjects whose edges are all inferred from course order. */
  courseOrderSubjects: Set<string>;
}

export function buildGraph(subjects: readonly Subject[], level: EducationLevel): KnowledgeGraph {
  const graph: KnowledgeGraph = { level, nodes: new Map(), parents: new Map(), children: new Map(), courseOrderSubjects: new Set() };
  const scoped = subjects.filter((s) => s.level === level);

  for (const subject of scoped) {
    sortedTopics(subject).forEach((topic, topicOrder) => {
      sortedSubtopics(topic).forEach((subtopic, order) => {
        graph.nodes.set(subtopic.id, {
          id: subtopic.id,
          name: subtopic.name,
          topicId: topic.id,
          topicName: topic.name,
          topicOrder,
          order,
          subjectId: subject.id,
          subjectName: subject.name,
          classLevels: classLevelsForSubtopic(topic, subtopic),
          topicClassLevels: topic.classLevels,
          yearGated: subject.level !== "undergraduate",
        });
        graph.parents.set(subtopic.id, []);
        graph.children.set(subtopic.id, []);
      });
    });
  }

  for (const subject of scoped) {
    // One listed prerequisite anywhere means a person has ordered this course: a unit with none is then a real
    // starting point, so nothing is inferred for it.
    const listed = subject.topics.some((t) => t.subtopics.some((s) => s.prerequisites.length > 0));
    if (listed) {
      for (const topic of subject.topics) {
        for (const subtopic of topic.subtopics) {
          // Unknown ids and other levels are content errors (content:validate); the graph just leaves them out.
          for (const from of new Set(subtopic.prerequisites)) addEdge(graph, { from, to: subtopic.id, kind: "listed" });
        }
      }
    } else if (level === "undergraduate") {
      graph.courseOrderSubjects.add(subject.id);
      for (const edge of courseOrderEdges(subject)) addEdge(graph, edge);
    }
  }
  return graph;
}

/** Each subtopic after the one before it in its topic; each topic's first after the previous topic's last. */
export function courseOrderEdges(subject: Subject): GraphEdge[] {
  const edges: GraphEdge[] = [];
  let previous: string | null = null;
  for (const topic of sortedTopics(subject)) {
    for (const subtopic of sortedSubtopics(topic)) {
      if (previous) edges.push({ from: previous, to: subtopic.id, kind: "course-order" });
      previous = subtopic.id;
    }
  }
  return edges;
}

/** Secondary school in teaching order: JSS content is behind every SS student. */
export const SCHOOL_ORDER = ["JSS1", "JSS2", "JSS3", "SS1", "SS2", "SS3"];

/**
 * Whether the student has been taught this subtopic by now: some class it is taught in is the
 * student's own or earlier, counting JSS as earlier than SS (unlike the library, which keeps the
 * bands apart, a JSS prerequisite really has been taught to an SS student). An SS1 student is
 * never sent back to an SS2 subtopic. Lessons of another curriculum (IGCSE for a JSS or SS student, and the other
 * way round) were never taught to this one.
 */
export function taughtByClass(node: Pick<GraphNode, "yearGated" | "topicClassLevels" | "classLevels">, studentClass: string | undefined): boolean {
  if (!node.yearGated || !studentClass) return true;
  const ladder = classLadder(studentClass);
  const student = ladder.indexOf(studentClass);
  if (student < 0) return true;
  const reached = (levels: string[]) => {
    const known = levels.map((l) => ladder.indexOf(l)).filter((i) => i >= 0);
    return levels.length === 0 || (known.length > 0 && Math.min(...known) <= student);
  };
  return reached(node.topicClassLevels) && reached(node.classLevels);
}

function addEdge(graph: KnowledgeGraph, edge: GraphEdge): void {
  if (edge.from === edge.to || !graph.nodes.has(edge.from) || !graph.nodes.has(edge.to)) return;
  if (graph.parents.get(edge.to)!.some((e) => e.from === edge.from)) return;
  graph.parents.get(edge.to)!.push(edge);
  graph.children.get(edge.from)!.push(edge);
}

function sortedTopics(subject: Subject) {
  return [...subject.topics].sort((a, b) => a.order - b.order);
}

function sortedSubtopics(topic: Subject["topics"][number]) {
  return [...topic.subtopics].sort((a, b) => a.order - b.order);
}

/** The node's name, with its subject when it sits in another one: "Graphs (Mathematics)". */
export function nodeLabel(graph: KnowledgeGraph, id: string, fromSubjectId?: string): string {
  const node = graph.nodes.get(id);
  if (!node) return id;
  return fromSubjectId && node.subjectId !== fromSubjectId ? `${node.name} (${node.subjectName})` : node.name;
}

/** Curriculum order: subject, topic position, subtopic position, then id. */
export function compareNodes(a: GraphNode, b: GraphNode): number {
  return a.subjectId.localeCompare(b.subjectId) || a.topicOrder - b.topicOrder || a.order - b.order || a.id.localeCompare(b.id);
}

/** Whether every edge into this node was inferred from course order (so the UI says so). */
export function inCourseOrder(graph: KnowledgeGraph, id: string): boolean {
  const node = graph.nodes.get(id);
  return Boolean(node && graph.courseOrderSubjects.has(node.subjectId));
}
