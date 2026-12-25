import "server-only";
import { getContentIndex, idSlug } from "@/lib/content/loader";
import type { Subject } from "@/lib/content/schema";
import { classLevelName } from "@/lib/domain/classes/labels";
import { buildListView, type ListGroup } from "@/lib/domain/knowledge-graph/list-view";
import { buildMapView, type MapNode, type MapView } from "@/lib/domain/knowledge-graph/map-view";
import { placedPastIds } from "@/lib/domain/placement/state";
import type { StudentProfile } from "@/lib/domain/student/types";
import { graphFor, lastPractisedLabel, linksFor } from "./service";

export interface MapNodeData extends MapNode {
  learnHref: string | null;
  practiceHref: string | null;
  stuckHref: string | null;
  /** Another topic's map, for a node from outside the topic shown. */
  mapHref: string | null;
  lastPractised: string;
  /** "Taught from SS2" when the student's class has not reached it. */
  laterLabel: string | null;
  /** Sequential learners: why its topic is not open yet. */
  locked: string | null;
}

export interface SubjectMapData extends Omit<MapView, "nodes"> {
  nodes: MapNodeData[];
  list: ListGroup[];
  clusterHrefs: Record<string, string>;
  /** List items' learn links, by subtopic id. */
  listHrefs: Record<string, string>;
}

interface Progression {
  subject: Subject;
  isUnlocked: (topicId: string) => boolean;
  lockReason: (topicId: string) => string | null;
}

/** The subject map for one student: the class-scoped topics they can see, mastery, and where each node leads. */
export function subjectMapData(profile: StudentProfile, progression: Progression, focusTopicSlug?: string): SubjectMapData {
  const subject = progression.subject;
  const graph = graphFor(profile.educationLevel);
  const subjectSlug = idSlug(subject.id);
  const studentClass = profile.educationLevel === "secondary" ? profile.classLevel : undefined;
  const topics = subject.topics.map((t) => ({ id: t.id, name: t.name, subtopicIds: t.subtopics.map((s) => s.id) }));
  const focus = focusTopicSlug ? subject.topics.find((t) => idSlug(t.id) === focusTopicSlug)?.id : undefined;
  const scope = {
    subjectId: subject.id,
    topics,
    mastery: profile.mastery,
    studentClass,
    courseIds: programmeCourseIds(profile),
    focusTopicId: focus ?? null,
    placedPast: placedPastIds(profile.placement, profile.mastery),
  };
  const view = buildMapView(graph, scope);

  const nodes: MapNodeData[] = view.nodes.map((node) => {
    const links = linksFor(node.id);
    const own = node.subjectId === subject.id;
    const locked = own && !progression.isUnlocked(node.topicId) ? (progression.lockReason(node.topicId) ?? "This topic opens later.") : null;
    const open = !node.laterInSchool && !locked;
    const shownHere = node.role === "own" || (view.mode === "whole" && own);
    return {
      ...node,
      learnHref: open ? (links?.learnHref ?? null) : null,
      practiceHref: open ? (links?.practiceHref ?? null) : null,
      stuckHref: open && node.stuck ? (links?.stuckHref ?? null) : null,
      mapHref: shownHere || node.laterInSchool ? null : (links?.mapHref ?? null),
      lastPractised: lastPractisedLabel(node.lastPractisedAt),
      laterLabel: node.laterInSchool ? laterLabel(graph.nodes.get(node.id)?.classLevels ?? []) : null,
      locked,
    };
  });

  const list = buildListView(graph, scope);
  const listHrefs: Record<string, string> = {};
  for (const id of topics.flatMap((t) => t.subtopicIds)) {
    const href = linksFor(id)?.learnHref;
    if (href) listHrefs[id] = href;
  }

  return {
    ...view,
    nodes,
    list,
    listHrefs,
    clusterHrefs: Object.fromEntries(subject.topics.map((t) => [t.id, `/library/${subjectSlug}?view=map&topic=${idSlug(t.id)}`])),
  };
}

/** The courses of the student's programme and any they added; undefined when there is no programme to go by. */
function programmeCourseIds(profile: StudentProfile): ReadonlySet<string> | undefined {
  const { educationLevel, programmeId } = profile;
  if (educationLevel !== "undergraduate" || !programmeId) return undefined;
  const inProgramme = getContentIndex().subjects.filter((s) => s.programmes?.includes(programmeId)).map((s) => s.id);
  return new Set([...inProgramme, ...profile.selectedSubjectIds]);
}

function laterLabel(classLevels: string[]): string {
  const first = classLevels[0];
  return first ? `Taught from ${classLevelName(first)}` : "Taught later in school";
}
