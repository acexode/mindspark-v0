import "server-only";
import { getSubject, idSlug } from "@/lib/content/loader";
import { buildCandidates } from "@/lib/content/navigation";
import { progressionContextFor, subjectProgression } from "@/lib/content/topic-progress";
import { localDate } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";
import { buildWeekPlan, keptSessions } from "@/lib/domain/planner/schedule";
import { academicPlannerPriorities } from "@/lib/server/academics/service";
import type { PlannerState, PlannerSubject, WeekPlan } from "@/lib/domain/planner/types";
import { getRecord } from "@/lib/domain/mastery/mastery";
import { isStuck, rootCauses } from "@/lib/domain/knowledge-graph/root-causes";
import { placedPastIds } from "@/lib/domain/placement/state";
import { updateProfile } from "@/lib/server/profile/store";
import { graphFor, rootCauseInputFor } from "@/lib/server/knowledge-graph/service";

/**
 * The student's enrolled subjects as the planner sees them: only subtopics they can open now
 * (class-scoped, and inside unlocked topics for sequential learners), in curriculum order.
 */
export function plannerSubjects(profile: StudentProfile): PlannerSubject[] {
  const ctx = progressionContextFor(profile);
  // University: courses that matter more for the CGPA (units × room to improve, from the GPA page) get more time.
  const priorities = academicPlannerPriorities(profile);
  const placedPast = placedPastIds(profile.placement, profile.mastery);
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
    return [{ id, name: subject.name, slug: idSlug(id), accent: subject.accentColor, candidates, placedPast, gradePriority: priorities[id], rootCauses: causesFor(profile, candidates) }];
  });
}

/**
 * For each stuck candidate, the strongest root cause the planner can act on: one that is open to the student in the
 * same subject. A stronger cause in another subject is what Why am I stuck? is for; it must not hide this one.
 */
function causesFor(profile: StudentProfile, candidates: PlannerSubject["candidates"]): PlannerSubject["rootCauses"] {
  const graph = graphFor(profile.educationLevel);
  const input = rootCauseInputFor(profile);
  const open = new Set(candidates.map((c) => c.subtopicId));
  const found: NonNullable<PlannerSubject["rootCauses"]> = {};
  for (const c of candidates) {
    if (!isStuck(getRecord(profile.mastery, c.subtopicId))) continue;
    const cause = rootCauses(graph, input, c.subtopicId).find((r) => open.has(r.subtopicId));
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
    kept: keptOn(profile.planner, today),
    weekOf,
  });
}

const keptOn = (planner: PlannerState, today: string) => (planner.today?.date === today ? planner.today.sessions : []);

/**
 * This week's plan for a page to show. The first time a day is shown its sessions are kept on the profile, so what
 * the student learns today changes the days after it and never the list they are working through.
 */
export async function showWeekPlan(profile: StudentProfile, today = plannerToday()): Promise<{ profile: StudentProfile; plan: WeekPlan | null }> {
  const plan = weekPlanFor(profile, today);
  if (!plan || !profile.planner) return { profile, plan };
  const seen = profile.planner;
  const sessions = keptSessions(plan, profile.mastery, keptOn(seen, today));
  if (!sessions) return { profile, plan };
  const saved = await updateProfile((current) => {
    // Another tab got here first, or the settings changed: theirs stands.
    if (!current.planner || current.planner.settings.updatedAt !== seen.settings.updatedAt || JSON.stringify(current.planner.today) !== JSON.stringify(seen.today)) return current;
    return { ...current, planner: { ...current.planner, today: { date: today, sessions } } };
  });
  return { profile: saved, plan: weekPlanFor(saved, today) };
}
