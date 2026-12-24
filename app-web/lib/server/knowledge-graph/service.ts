import "server-only";
import { getContentIndex, getLesson, getQuestions, idSlug, type ContentIndex } from "@/lib/content/loader";
import type { EducationLevel } from "@/lib/content/schema";
import { buildGraph, taughtByClass, type KnowledgeGraph } from "@/lib/domain/knowledge-graph/graph";
import { isStuck, rootCauses, strongestRootCause, type RootCause, type RootCauseInput } from "@/lib/domain/knowledge-graph/root-causes";
import { getRecord } from "@/lib/domain/mastery/mastery";
import { localDate } from "@/lib/domain/student/activity";
import { daysBetween } from "@/lib/domain/planner/dates";
import { placedPastIds, readPlacement } from "@/lib/domain/placement/state";
import type { StudentProfile } from "@/lib/domain/student/types";

/** The graph per level, built once per content index (the index itself is cached by the loader). */
const cache = new WeakMap<ContentIndex, Map<EducationLevel, KnowledgeGraph>>();

export function graphFor(level: EducationLevel, index: ContentIndex = getContentIndex()): KnowledgeGraph {
  let byLevel = cache.get(index);
  if (!byLevel) {
    byLevel = new Map();
    cache.set(index, byLevel);
  }
  let graph = byLevel.get(level);
  if (!graph) {
    graph = buildGraph(index.subjects, level);
    byLevel.set(level, graph);
  }
  return graph;
}

export function rootCauseInputFor(profile: StudentProfile): RootCauseInput {
  const seen = new Set(Object.keys(profile.visitedSubtopicIds ?? {}));
  for (const [id, record] of Object.entries(profile.mastery)) if (record.evidenceCount > 0) seen.add(id);
  return {
    mastery: profile.mastery,
    seen,
    placedPast: placedPastIds(readPlacement(profile.placement), profile.mastery),
    studentClass: profile.educationLevel === "secondary" ? profile.classLevel : undefined,
  };
}

/** Where a subtopic's lesson and practice live; null when there is none (or not for this class yet). */
export interface SubtopicLinks {
  learnHref: string | null;
  practiceHref: string | null;
  stuckHref: string;
  topicHref: string;
  mapHref: string;
}

export function linksFor(subtopicId: string, index: ContentIndex = getContentIndex()): SubtopicLinks | null {
  const entry = index.subtopicById.get(subtopicId);
  if (!entry) return null;
  const s = idSlug(entry.subject.id);
  const t = idSlug(entry.topic.id);
  const u = idSlug(subtopicId);
  return {
    learnHref: getLesson(subtopicId) ? `/learn/${s}/${t}/${u}` : null,
    practiceHref: getQuestions(subtopicId).length > 0 ? `/practice/${s}/${t}?subtopic=${u}` : null,
    stuckHref: `/learn/${s}/${t}/${u}/stuck`,
    topicHref: `/library/${s}/${t}`,
    mapHref: `/library/${s}?view=map&topic=${t}`,
  };
}

/** "Practised today", "Practised 5 days ago", "Not practised yet". */
export function lastPractisedLabel(at: string | null, today = localDate()): string {
  if (!at) return "Not practised yet";
  const days = daysBetween(localDate(new Date(at)), today);
  if (days <= 0) return "Practised today";
  if (days === 1) return "Practised yesterday";
  if (days < 60) return `Practised ${days} days ago`;
  return `Practised ${Math.round(days / 30)} months ago`;
}

export interface RootCauseSuggestion extends RootCause {
  name: string;
  subjectName: string;
  targetName: string;
  links: SubtopicLinks;
}

function withLinks(graph: KnowledgeGraph, cause: RootCause): RootCauseSuggestion | null {
  const links = linksFor(cause.subtopicId);
  const node = graph.nodes.get(cause.subtopicId);
  if (!links || !node) return null;
  return { ...cause, name: node.name, subjectName: node.subjectName, targetName: graph.nodes.get(cause.targetId)?.name ?? "", links };
}

/** Why am I stuck? on one subtopic: up to two suggestions with reasons and where to go. */
export function whyStuck(profile: StudentProfile, subtopicId: string): RootCauseSuggestion[] {
  const graph = graphFor(profile.educationLevel);
  return rootCauses(graph, rootCauseInputFor(profile), subtopicId)
    .map((cause) => withLinks(graph, cause))
    .filter((s): s is RootCauseSuggestion => s !== null);
}

/** The root cause strong enough to put on Home, across the student's own subjects; null when none is. */
export function homeRootCause(profile: StudentProfile): RootCauseSuggestion | null {
  const graph = graphFor(profile.educationLevel);
  const input = rootCauseInputFor(profile);
  const subjects = new Set(profile.selectedSubjectIds);
  const candidates = Object.keys(profile.mastery).filter((id) => {
    const node = graph.nodes.get(id);
    return node && subjects.has(node.subjectId) && taughtByClass(node, input.studentClass);
  });
  const cause = strongestRootCause(graph, input, candidates);
  return cause ? withLinks(graph, cause) : null;
}

/** The target's record, for the Why am I stuck? page header. */
export function stuckSummary(profile: StudentProfile, subtopicId: string) {
  const record = getRecord(profile.mastery, subtopicId);
  const graph = graphFor(profile.educationLevel);
  const parents = (graph.parents.get(subtopicId) ?? []).length;
  return { record, parents, courseOrder: graph.courseOrderSubjects.has(graph.nodes.get(subtopicId)?.subjectId ?? "") };
}

/** From the cause to the stuck subtopic, with each step's score (null when not started). */
export function chainFor(profile: StudentProfile, cause: RootCause): { name: string; score: number | null }[] {
  const graph = graphFor(profile.educationLevel);
  const subjectId = graph.nodes.get(cause.targetId)?.subjectId;
  return [cause.subtopicId, ...cause.via, cause.targetId].map((id) => {
    const record = getRecord(profile.mastery, id);
    const node = graph.nodes.get(id);
    const name = node && node.subjectId !== subjectId ? `${node.name} (${node.subjectName})` : (node?.name ?? id);
    return { name, score: record.evidenceCount > 0 ? record.score : null };
  });
}

/** Why am I stuck? offered after a session, naming the likely cause. */
export interface StuckOffer {
  subtopicId: string;
  name: string;
  score: number;
  href: string;
  /** The first suggestion's subtopic, and whether it is weak or not yet started. */
  causeName: string;
  causeKind: RootCause["kind"];
  /** The placement check took the student past the cause. */
  causePlacedPast: boolean;
  causeScore: number | null;
}

/** At most this many offers after one session, weakest first. */
export const MAX_STUCK_OFFERS = 2;

/**
 * Of the subtopics a session touched, the ones now low enough to offer Why am I stuck? (`isStuck`) for which the
 * search finds something earlier to go back to. A subtopic with nothing weaker behind it is left out: its page would
 * only say the gap is in the subtopic itself, which the session already showed.
 */
export function stuckOffers(profile: StudentProfile, subtopicIds: readonly string[]): StuckOffer[] {
  const graph = graphFor(profile.educationLevel);
  const offers: StuckOffer[] = [];
  for (const id of new Set(subtopicIds)) {
    const record = getRecord(profile.mastery, id);
    if (!graph.nodes.has(id) || !isStuck(record)) continue;
    const [cause] = whyStuck(profile, id);
    const links = linksFor(id);
    if (!cause || !links) continue;
    offers.push({
      subtopicId: id,
      name: graph.nodes.get(id)!.name,
      score: record.score,
      href: links.stuckHref,
      causeName: cause.name,
      causeKind: cause.kind,
      causePlacedPast: cause.placedPast,
      causeScore: cause.kind === "untested" ? null : cause.score,
    });
  }
  return offers.sort((a, b) => a.score - b.score || a.subtopicId.localeCompare(b.subtopicId)).slice(0, MAX_STUCK_OFFERS);
}
