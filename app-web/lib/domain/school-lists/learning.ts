import type { MasteryMap } from "@/lib/domain/mastery/mastery";

/**
 * How well a class knows a subject, from what each student has practised (docs/schools-design.md §4). A lesson counts for a
 * student once they have answered enough questions on it, and the class gets a figure once enough students have one. Below
 * either, the page says so and shows none: a figure from two answers would be a rumour, and one from a single student a name.
 */
export const MIN_ANSWERS = 5;
export const MIN_STUDENTS = 3;
/** The same marks the student's own page uses: under 40 is still finding it hard, 65 and over knows it well. */
export const BEHIND = 40;
export const KNOWS = 65;

export type Standing = "knows" | "getting-there" | "behind" | "unknown";
export const STANDING_WORDS: Record<Standing, string> = { knows: "Knows it well", "getting-there": "Getting there", behind: "Finding it hard", unknown: "Too few answers" };

export const standingOf = (score: number | null): Standing => (score === null ? "unknown" : score >= KNOWS ? "knows" : score >= BEHIND ? "getting-there" : "behind");

/** The average over the lessons with enough answers, or null. Lessons not begun are left out: they say nothing yet. */
export function topicScore(mastery: MasteryMap, subtopicIds: readonly string[]): number | null {
  const enough = subtopicIds.flatMap((id) => {
    const r = mastery[id];
    return r && r.evidenceCount >= MIN_ANSWERS ? [r.score] : [];
  });
  return enough.length === 0 ? null : Math.round(enough.reduce((n, s) => n + s, 0) / enough.length);
}

export interface TopicOf {
  id: string;
  name: string;
  subtopicIds: string[];
}
export interface Learner {
  /** The place on the class list, never the profile. */
  id: string;
  name: string;
  mastery: MasteryMap;
}

export interface ClassTopic {
  id: string;
  name: string;
  /** Students with enough answers. */
  counted: number;
  /** The class's figure, or null when too few are counted. */
  score: number | null;
  knows: number;
  gettingThere: number;
  behind: number;
}
export interface ClassTopicNamed extends ClassTopic {
  behindNames: string[];
}
export interface StudentTopics {
  id: string;
  name: string;
  /** Answers in this subject, in all. */
  answers: number;
  /** One for each topic, in order. */
  topics: Standing[];
  /** The two lowest topics they are behind on. */
  needs: string[];
}

export function classTopics(topics: readonly TopicOf[], learners: readonly Learner[]): ClassTopicNamed[] {
  return topics.map((t) => {
    const scores = learners.flatMap((l) => {
      const score = topicScore(l.mastery, t.subtopicIds);
      return score === null ? [] : [{ name: l.name, score }];
    });
    const enough = scores.length >= MIN_STUDENTS;
    const how = (s: Standing) => scores.filter((x) => standingOf(x.score) === s);
    return {
      id: t.id,
      name: t.name,
      counted: scores.length,
      score: enough ? Math.round(scores.reduce((n, s) => n + s.score, 0) / scores.length) : null,
      knows: how("knows").length,
      gettingThere: how("getting-there").length,
      behind: how("behind").length,
      behindNames: how("behind").sort((a, b) => a.score - b.score).map((s) => s.name),
    };
  });
}

export function studentTopics(topics: readonly TopicOf[], learners: readonly Learner[]): StudentTopics[] {
  return learners.map((l) => {
    const scores = topics.map((t) => topicScore(l.mastery, t.subtopicIds));
    const low = scores.flatMap((score, i) => (score !== null && score < BEHIND ? [{ score, name: topics[i]!.name }] : [])).sort((a, b) => a.score - b.score);
    const answers = topics.flatMap((t) => t.subtopicIds).reduce((n, id) => n + (l.mastery[id]?.evidenceCount ?? 0), 0);
    return { id: l.id, name: l.name, answers, topics: scores.map(standingOf), needs: low.slice(0, 2).map((x) => x.name) };
  });
}

/** For someone who sees totals only: no names, and nothing at all about fewer than MIN_STUDENTS. */
export function withoutNames(topics: readonly ClassTopicNamed[]): ClassTopic[] {
  return topics.map((t) => {
    const enough = t.counted >= MIN_STUDENTS;
    return { id: t.id, name: t.name, counted: t.counted, score: t.score, knows: enough ? t.knows : 0, gettingThere: enough ? t.gettingThere : 0, behind: enough ? t.behind : 0 };
  });
}

/** Mistake patterns as counts. One held by fewer than MIN_STUDENTS is left out: a teacher could tell who it was. */
export function patternCounts(perStudent: ReadonlyArray<readonly string[]>, nameOf: (id: string) => string | null): Array<{ name: string; students: number }> {
  const counts = new Map<string, number>();
  for (const ids of perStudent) for (const id of new Set(ids)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts]
    .filter(([, n]) => n >= MIN_STUDENTS)
    .flatMap(([id, students]) => {
      const name = nameOf(id);
      return name ? [{ name, students }] : [];
    })
    .sort((a, b) => b.students - a.students || a.name.localeCompare(b.name));
}
