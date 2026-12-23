import { placedPastIds, readPlacement } from "@/lib/domain/placement/state";
import type { PlacementTrack } from "@/lib/domain/placement/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { classLevelsForSubtopic, isSecondaryClass } from "./class-visibility";
import { scopeSubjectForStudent } from "./courses";
import { getSubject } from "./loader";
import { SECONDARY_CLASS_LEVELS } from "@/lib/domain/student/types";
import type { Subject, Subtopic, Topic } from "./schema";
import { sortTopicsForProgression } from "@/lib/domain/mastery/progression";

/** How many classes before the student's own a subtopic is first taught (0 for their own, -1 for the one before). */
function bandOf(topic: Topic, subtopic: Subtopic, classLevel: string): number {
  const order = SECONDARY_CLASS_LEVELS as readonly string[];
  const taught = classLevelsForSubtopic(topic, subtopic)
    .filter(isSecondaryClass)
    .map((level) => order.indexOf(level));
  return Math.min(0, Math.min(...taught, order.indexOf(classLevel)) - order.indexOf(classLevel));
}

/** A subject as the placement check sees it: what the class can see, a track per topic, earliest class first. */
export function placementTracks(subject: Subject, classLevel: string, askableAs: (subtopicId: string) => "question" | "passage" | null): PlacementTrack[] {
  const scoped = scopeSubjectForStudent(subject, classLevel, "secondary");
  return sortTopicsForProgression(scoped.topics).map((topic) => ({
    topicId: topic.id,
    topicName: topic.name,
    stops: topic.subtopics
      .map((s) => {
        const how = askableAs(s.id);
        return { subtopicId: s.id, name: s.name, band: bandOf(topic, s, classLevel), askable: how !== null, ...(how === "passage" ? { passage: true } : {}) };
      })
      .sort((a, b) => a.band - b.band),
  }));
}

/**
 * What the recommendations need from placement: what to pass over, and where the student starts in each topic they were
 * placed part-way into (and the first topic with anything ahead, so Home and the result screen always agree).
 */
export function placementGuide(profile: StudentProfile): { placedPast: Set<string>; startingPoints: Map<string, string> } {
  const startingPoints = new Map<string, string>();
  for (const [subjectId, entry] of Object.entries(readPlacement(profile.placement))) {
    const subject = getSubject(subjectId);
    if (!entry.result || !subject) continue;
    const past = new Set(entry.result.pastSubtopicIds);
    let first = true;
    for (const track of placementTracks(subject, profile.classLevel, () => null)) {
      const start = track.stops.find((s) => !past.has(s.subtopicId));
      if (!start) continue;
      if (track.stops.some((s) => past.has(s.subtopicId))) {
        startingPoints.set(start.subtopicId, `This is where you start in ${track.topicName}. You showed us you know what comes before it.`);
      } else if (first) {
        startingPoints.set(start.subtopicId, `This is where you start in ${track.topicName}, from the questions you answered.`);
      }
      first = false;
    }
  }
  return { placedPast: placedPastIds(profile.placement, profile.mastery), startingPoints };
}
