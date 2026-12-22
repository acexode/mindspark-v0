import "server-only";
import { getSubject, idSlug } from "@/lib/content/loader";
import { allSubtopicIds, subtopicIdsForTopic } from "@/lib/content/navigation";
import { cityFor, cityForWeek, gridPercent, type City } from "@/lib/domain/arena/grid";
import { initialRating, practisedMastery, topicRating } from "@/lib/domain/arena/rating";
import { readArena, type ArenaMatch, type SubjectRating } from "@/lib/domain/arena/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import type { ArenaSubject } from "./bank";

/** One city on a subject's map: the topic it stands for, how much of it is lit, and what a match there would be like. */
export interface CityNode {
  city: City;
  topicId: string;
  topicSlug: string;
  topicName: string;
  light: number;
  wins: number;
  /** Enough reviewed questions for a match, at the student's class. A city without them is drawn but cannot be chosen. */
  open: boolean;
  /** The rating Blackout would be pitched near. */
  pitch: number;
  mastery: { score: number; evidence: number };
  best: { score: number; total: number; ms: number } | null;
}

export interface SubjectMap {
  id: string;
  slug: string;
  name: string;
  rating: SubjectRating | null;
  percent: number;
  cities: CityNode[];
}

/** The student's map of one subject: every topic is a city, in course order along the power line. */
export function subjectMap(s: ArenaSubject, profile: StudentProfile): SubjectMap {
  const arena = readArena(profile.arena);
  const open = new Set(s.topics.map((t) => t.topic.id));
  const subjectMastery = practisedMastery(profile.mastery, allSubtopicIds(s.subject));
  const rating = arena.ratings[s.subject.id]?.rating ?? initialRating(subjectMastery);
  const topics = s.subject.topics;
  const cities = topics.map((topic, i): CityNode => {
    const mastery = practisedMastery(profile.mastery, subtopicIdsForTopic(topic));
    const best = arena.bests[topic.id];
    return {
      city: cityFor(i, topics.length),
      topicId: topic.id,
      topicSlug: idSlug(topic.id),
      topicName: topic.name,
      light: arena.grid[topic.id]?.light ?? 0,
      wins: arena.grid[topic.id]?.wins ?? 0,
      open: open.has(topic.id),
      pitch: topicRating(rating, mastery, subjectMastery),
      mastery,
      best: best ? { score: best.score, total: best.total, ms: best.ms } : null,
    };
  });
  // Only the cities that can be played count towards the whole, so a class is never held back by topics it has not met.
  const percent = gridPercent(arena.grid, cities.filter((c) => c.open).map((c) => c.topicId));
  return { id: s.subject.id, slug: idSlug(s.subject.id), name: s.subject.name, rating: arena.ratings[s.subject.id] ?? null, percent, cities };
}

/** The city a match is fought in: its topic's, or the week's for a weekly set. */
export function matchCity(match: Pick<ArenaMatch, "subjectId" | "topicId" | "week">): City {
  const topics = getSubject(match.subjectId)?.topics ?? [];
  const i = topics.findIndex((t) => t.id === match.topicId);
  return i === -1 ? cityForWeek(match.week ?? "01") : cityFor(i, topics.length);
}
