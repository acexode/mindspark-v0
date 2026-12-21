import "server-only";
import type { Lab } from "@/lib/content/lab-schema";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { finishLab, labStateOf } from "@/lib/domain/labs/state";
import type { LabAttempt } from "@/lib/domain/labs/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { applyCourseEvidence } from "@/lib/server/exams/record";

/** A whole practical is hard work: it counts as a difficulty-3 answer for each subtopic it covers. */
const LAB_DIFFICULTY = 3;

/**
 * A finished experiment: kept on the profile, and counted for course mastery through the same path UTME and SSCE
 * answers take, once per linked subtopic, as right when the experiment earned 60% or more. One `answer` event per
 * subtopic (source `lab`, the lab id in place of a question id) goes into `into`; the caller logs them after writing.
 */
export function applyLabResult(profile: StudentProfile, lab: Lab, attempt: LabAttempt, passed: boolean, today: string, into: EvidenceEvent[]): StudentProfile {
  let next = profile;
  for (const subtopicId of lab.subtopicIds) {
    next = applyCourseEvidence(next, { id: lab.id, subtopicId, difficulty: LAB_DIFFICULTY }, passed, today, { src: "lab", into });
  }
  return { ...next, labs: finishLab(labStateOf(next), attempt) };
}
