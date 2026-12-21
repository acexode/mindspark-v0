import "server-only";
import { getSubject, idSlug } from "@/lib/content/loader";
import { buildCandidates } from "@/lib/content/navigation";
import { progressionContextFor, subjectProgression } from "@/lib/content/topic-progress";
import { localDate } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";
import { buildWeekPlan } from "@/lib/domain/planner/schedule";
import { academicPlannerPriorities } from "@/lib/server/academics/service";
import type { PlannerSubject, WeekPlan } from "@/lib/domain/planner/types";
import { getRecord } from "@/lib/domain/mastery/mastery";
import { isStuck, rootCauses } from "@/lib/domain/knowledge-graph/root-causes";
import { graphFor, rootCauseInputFor } from "@/lib/server/knowledge-graph/service";

/**
 * The student's enrolled subjects as the planner sees them: only subtopics they can open now
 * (class-scoped, and inside unlocked topics for sequential learners), in curriculum order.
 */
export function plannerSubjects(profile: StudentProfile): PlannerSubject[] {
  const ctx = progressionContextFor(profile);
  // University: courses that matter more for the CGPA (units × room to improve, from the GPA page) get more time.
  const priorities = academicPlannerPriorities(profile);
  return profile.selectedSubjectIds.flatMap((id) => {
    const subject = getSubject(id);
    if (!subject) return [];
    const progression = subjectProgression(subject, ctx);
    const topicOrder = new Map(progression.subject.topics.map((t, i) => [t.id, i]));
    const candidates = buildCandidates([id], profile.classLevel)
      .filter((c) => progression.unlockedSubtopicIds.has(c.subtopicId) && (c.hasLesson || c.questionCount > 0))
      .map((c, i) => ({ c, i }))
      .sort((a, b) => (topicOrder.get(a.c.topicId) ?? 0) - (topicOrder.get(b.c.topicId) ?? 0) || a.i - b.i)
      .map(({ c }) => c);
    return [{ id, name: subject.name, slug: idSlug(id), accent: subject.accentColor, candidates, gradePriority: priorities[id], rootCauses: causesFor(profile, candidates) }];
  });
}

/** For each stuck candidate, its strongest root cause (the planner uses it only if the cause is open too). */
function causesFor(profile: StudentProfile, candidates: PlannerSubject["candidates"]): PlannerSubject["rootCauses"] {
  const graph = graphFor(profile.educationLevel);
  const input = rootCauseInputFor(profile);
  const found: NonNullable<PlannerSubject["rootCauses"]> = {};
  for (const c of candidates) {
    if (!isStuck(getRecord(profile.mastery, c.subtopicId))) continue;
    const [cause] = rootCauses(graph, input, c.subtopicId);
    if (cause) found[c.subtopicId] = { subtopicId: cause.subtopicId, reason: cause.reason };
  }
  return found;
}

export function plannerToday(): string {
  return localDate();
}

/** Null until the student has set the planner up. */
export function weekPlanFor(profile: StudentProfile, today = plannerToday(), weekOf?: string): WeekPlan | null {
  if (!profile.planner) return null;
  return buildWeekPlan({
    today,
    settings: profile.planner.settings,
    subjects: plannerSubjects(profile),
    mastery: profile.mastery,
    marks: profile.planner.marks,
    weekOf,
  });
}
