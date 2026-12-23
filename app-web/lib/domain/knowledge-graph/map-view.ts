import { getRecord, type MasteryMap, type MasteryState } from "@/lib/domain/mastery/mastery";
import { compareNodes, nodeLabel, taughtByClass, type EdgeKind, type GraphNode, type KnowledgeGraph } from "./graph";
import { layout, type Layout } from "./layout";
import { isStuck } from "./root-causes";

/**
 * What the subject map shows: the subject's subtopics grouped by topic, plus the subtopics from elsewhere
 * that they build on (and, for one topic, what builds on it). Small subjects show every topic at once;
 * large ones show one topic at a time with a mini-map of the rest. Pure: positions come from `layout`.
 */

/** Above this many subtopics a subject is shown one topic at a time. */
export const CLUSTER_ABOVE = 40;
/** At most this many subtopics from elsewhere in each outer lane. */
export const OUTER_LANE_CAP = 9;
export const BUILDS_ON_LANE = "builds-on";
export const LEADS_TO_LANE = "leads-to";

export type MapRole = "own" | "builds-on" | "leads-to";

export interface MapNode {
  id: string;
  name: string;
  topicId: string;
  topicName: string;
  subjectId: string;
  subjectName: string;
  role: MapRole;
  state: MasteryState;
  score: number;
  evidenceCount: number;
  lastPractisedAt: string | null;
  /** Taught in a later class than the student's: drawn quietly, never suggested. */
  laterInSchool: boolean;
  /** Before the student's starting point and never practised (lib/domain/placement). Not studied, and never mastered. */
  placedPast: boolean;
  /** Low mastery on enough answers: offer Why am I stuck? */
  stuck: boolean;
  /** Labels of what it builds on ("Graphs (Mathematics)" when in another subject), and what builds on it. */
  needs: string[];
  leadsTo: string[];
  x: number;
  y: number;
}

export interface MapEdge {
  from: string;
  to: string;
  kind: EdgeKind;
  d: string;
}

/** One subtopic's mark on the mini-map. */
export type ClusterMark = MasteryState | "placed";

export interface MapCluster {
  topicId: string;
  name: string;
  /** Each subtopic in order: the mini-map draws one mark per subtopic. */
  states: ClusterMark[];
  score: number;
}

export interface MapView {
  subjectId: string;
  mode: "whole" | "cluster";
  focusTopicId: string | null;
  courseOrder: boolean;
  width: number;
  height: number;
  lanes: Layout["lanes"];
  nodes: MapNode[];
  edges: MapEdge[];
  clusters: MapCluster[];
}

export interface MapScope {
  subjectId: string;
  /** The topics the student can see, in order, each with its visible subtopic ids. */
  topics: { id: string; name: string; subtopicIds: string[] }[];
  /** Asked-for topic in cluster mode; defaults to the first with work left, else the first. */
  focusTopicId?: string | null;
  mastery: MasteryMap;
  studentClass?: string;
  /** From `placedPastIds`: before the student's starting points and never practised. */
  placedPast?: ReadonlySet<string>;
  /** University: the courses of the student's programme. What a shared course leads on to in another programme is left out. */
  courseIds?: ReadonlySet<string>;
}

export function buildMapView(graph: KnowledgeGraph, scope: MapScope): MapView {
  const total = scope.topics.reduce((n, t) => n + t.subtopicIds.length, 0);
  const mode = total > CLUSTER_ABOVE ? "cluster" : "whole";
  const focus = mode === "cluster" ? pickFocus(scope) : null;
  const shownTopics = focus ? scope.topics.filter((t) => t.id === focus) : scope.topics;
  const own = shownTopics.flatMap((t) => t.subtopicIds).filter((id) => graph.nodes.has(id));
  const ownSet = new Set(own);

  const leadsOn = (id: string) =>
    (graph.children.get(id) ?? []).filter((e) => {
      const to = graph.nodes.get(e.to)!.subjectId;
      return to === scope.subjectId || !scope.courseIds || scope.courseIds.has(to);
    });
  const outer = (direction: "parents" | "children") => {
    const found = new Set<string>();
    for (const id of own) {
      for (const e of direction === "parents" ? (graph.parents.get(id) ?? []) : leadsOn(id)) {
        const other = direction === "parents" ? e.from : e.to;
        if (!ownSet.has(other)) found.add(other);
      }
    }
    return [...found].map((id) => graph.nodes.get(id)!).sort(compareNodes).slice(0, OUTER_LANE_CAP).map((n) => n.id);
  };
  const buildsOn = outer("parents");
  const leadsTo = focus ? outer("children").filter((id) => !buildsOn.includes(id)) : [];

  const role = new Map<string, MapRole>([
    ...buildsOn.map((id) => [id, "builds-on"] as const),
    ...own.map((id) => [id, "own"] as const),
    ...leadsTo.map((id) => [id, "leads-to"] as const),
  ]);
  const shown = [...role.keys()];
  const laneOf = (n: GraphNode) => (role.get(n.id) === "own" ? n.topicId : role.get(n.id)!);
  const rank = new Map(shown.map((id) => graph.nodes.get(id)!).sort(compareNodes).map((n, i) => [n.id, i]));

  // Arrows between two subtopics from elsewhere are left out: they are not what this map is about.
  const edges = shown.flatMap((id) => (graph.parents.get(id) ?? []).filter((e) => role.has(e.from) && (role.get(e.from) === "own" || role.get(id) === "own")));
  const placed = layout({
    lanes: [
      { id: BUILDS_ON_LANE, label: buildsOnLabel(graph, focus !== null) },
      ...shownTopics.map((t) => ({ id: t.id, label: t.name })),
      { id: LEADS_TO_LANE, label: "Leads on to" },
    ],
    nodes: shown.map((id) => ({ id, lane: laneOf(graph.nodes.get(id)!), order: rank.get(id)! })),
    edges,
  });
  const at = new Map(placed.nodes.map((n) => [n.id, n]));
  const subjectId = scope.subjectId;

  const nodes: MapNode[] = shown.map((id) => {
    const node = graph.nodes.get(id)!;
    const record = getRecord(scope.mastery, id);
    return {
      id,
      name: node.name,
      topicId: node.topicId,
      topicName: node.topicName,
      subjectId: node.subjectId,
      subjectName: node.subjectName,
      role: role.get(id)!,
      state: record.state,
      score: record.score,
      evidenceCount: record.evidenceCount,
      lastPractisedAt: record.lastPractisedAt,
      laterInSchool: !taughtByClass(node, scope.studentClass),
      placedPast: scope.placedPast?.has(id) ?? false,
      stuck: isStuck(record),
      needs: (graph.parents.get(id) ?? []).map((e) => nodeLabel(graph, e.from, subjectId)),
      leadsTo: leadsOn(id).map((e) => nodeLabel(graph, e.to, subjectId)),
      x: at.get(id)!.x,
      y: at.get(id)!.y,
    };
  });

  return {
    subjectId,
    mode,
    focusTopicId: focus,
    courseOrder: graph.courseOrderSubjects.has(subjectId),
    width: placed.width,
    height: placed.height,
    lanes: placed.lanes,
    nodes,
    edges: placed.edges.map((e) => ({ ...e, kind: edges.find((x) => x.from === e.from && x.to === e.to)!.kind })),
    clusters: scope.topics.map((t) => {
      const records = t.subtopicIds.map((id) => getRecord(scope.mastery, id));
      const score = records.length ? Math.round(records.reduce((s, r) => s + r.score, 0) / records.length) : 0;
      return { topicId: t.id, name: t.name, states: records.map((r, i) => (scope.placedPast?.has(t.subtopicIds[i]!) ? "placed" : r.state)), score };
    }),
  };
}

function buildsOnLabel(graph: KnowledgeGraph, oneTopic: boolean): string {
  if (oneTopic) return "Comes first, from other topics";
  return graph.level === "undergraduate" ? "Comes first, from other courses" : "Comes first, from other subjects or classes";
}

function pickFocus(scope: MapScope): string | null {
  const asked = scope.topics.find((t) => t.id === scope.focusTopicId);
  if (asked) return asked.id;
  const unfinished = scope.topics.find((t) => t.subtopicIds.some((id) => !scope.placedPast?.has(id) && getRecord(scope.mastery, id).score < 65));
  return (unfinished ?? scope.topics[0])?.id ?? null;
}
