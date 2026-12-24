import type { Subject } from "@/lib/content/schema";
import { getSubject } from "@/lib/content/loader";
import { filterSubjectForClass } from "@/lib/content/class-visibility";
import type { StudentProfile } from "@/lib/domain/student/types";
import { localDate } from "@/lib/domain/student/activity";
import { appendEvidence } from "@/lib/server/evidence/store";
import { restoreMaterials } from "@/lib/server/materials/store";
import { restoreBoards } from "@/lib/server/board/store";
import { saveNewHomework } from "@/lib/server/homework/store";
import { updateProfileById } from "@/lib/server/profile/store";
import { saveAttempt } from "@/lib/server/teach-back/attempts";
import { restoreVivaSessions } from "@/lib/server/viva/store";

/** Every private thing a student can have, each with this in it, so a test can look for it where it must never be. */
export const PRIVATE = "zanzibar-secret";
const NEVER = "2999-12-31T00:00:00.000Z";

export async function plantPrivateThings(id: string): Promise<void> {
  const now = new Date().toISOString();
  await restoreMaterials(id, [
    { id: "m1", title: `${PRIVATE} notes`, source: "paste", createdAt: now, text: `${PRIVATE} text`, totalChars: 5, usedChars: 5, truncated: false, chat: [{ role: "student", text: `${PRIVATE} chat` }], questions: [], attempts: {} },
  ]);
  await saveNewHomework(id, { id: "h1", createdAt: now, deadline: NEVER, title: `${PRIVATE} homework`, source: "typed", stage: "confirm", readBy: "split", items: [] });
  await restoreBoards(id, [{ id: crypto.randomUUID(), title: `${PRIVATE} board`, doc: { v: 1, paper: "plain", items: [], geo: [], curves: [] } as never, createdAt: now, updatedAt: now, rev: 1 }]);
  await restoreVivaSessions(id, [{ id: "v-1", kind: "defence", title: `${PRIVATE} viva`, createdAt: now, updatedAt: now, status: "finished", sections: [], plan: [], turns: [], dropped: 0 } as never]);
  await saveAttempt(id, { id: "sec.mathematics.algebra.linear-equations", answer: `${PRIVATE} explanation`, marking: { mode: "quick", points: [], incorrect: [] }, coverage: 50, savedAt: now, deadline: NEVER });
  await appendEvidence(id, [
    { k: "tutor", at: now, sub: "sec.mathematics.algebra.linear-equations", mode: PRIVATE },
    { k: "answer", at: now, q: `${PRIVATE}-homework-question`, sub: "sec.mathematics.algebra.linear-equations", ok: true, src: "homework" },
  ]);
  await updateProfileById(id, (p) => ({ ...p, memory: { goals: [{ id: "g", text: `${PRIVATE} goal`, addedAt: now }], preferences: {}, hidden: [] } as never }));
}

export const lessonsFor = (subjectId: string, classLevel: string): Array<{ id: string; name: string }> =>
  filterSubjectForClass(getSubject(subjectId) as Subject, classLevel).topics.flatMap((t) => t.subtopics.map(({ id, name }) => ({ id, name })));

/** A busy week: study on `days` of the last few days, one lesson learnt from nothing this week and one that is weak. */
export async function busyWeek(id: string, { days = 4, finished, weak }: { days?: number; finished: string; weak: string }, extra: (p: StudentProfile) => StudentProfile = (p) => p): Promise<void> {
  const day = (back: number) => new Date(Date.now() - back * 86_400_000);
  const at = day(0).toISOString();
  const answers = [finished, weak].flatMap((sub, i) => Array.from({ length: 6 }, (_, n) => ({ k: "answer" as const, at, q: `${sub}.q${n}`, sub, ok: i === 0 || n === 0, src: "practice" as const })));
  await appendEvidence(id, answers);
  await updateProfileById(id, (p) =>
    extra({
      ...p,
      mastery: {
        ...p.mastery,
        [finished]: { subtopicId: finished, score: 82, state: "proficient", evidenceCount: 6, lastPractisedAt: at },
        [weak]: { subtopicId: weak, score: 24, state: "exploring", evidenceCount: 6, lastPractisedAt: at },
      },
      activity: { ...p.activity, ...Object.fromEntries(Array.from({ length: days }, (_, i) => [localDate(day(i)), { answered: 8, correct: 5, lessons: 1 }])) },
    }),
  );
}
