import "server-only";
import { CURRENT_EXPORT_VERSION, fileNameFor } from "@/lib/domain/portable/format";
import { migratePayload } from "@/lib/domain/portable/migrate";
import type { ExportPayload } from "@/lib/domain/portable/payload";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { myClasses } from "@/lib/server/classes/sitting";
import { readEvidence } from "@/lib/server/evidence/store";
import { encodeExport } from "@/lib/server/portable/codec";
import { APP_VERSION } from "@/lib/server/portable/service";
import { listIgcsePapers } from "@/lib/server/igcse/paper-store";
import { listSsceMocks } from "@/lib/server/ssce/mock-store";
import { listMocks } from "@/lib/server/utme/mock-store";
import { withCopies } from "@/lib/server/school-cards/keep";
import type { Child } from "./facts";

/**
 * The file a parent downloads for a child at school. It is the child's own `.mindspark` file with the private parts left
 * out: tutor chats, homework, study notes, boards, interview practice, what they wrote for Teach Me Back and what Mindspark
 * remembers about how they learn. Those stores are never read here, so nothing of theirs can slip in.
 */
const LEFT_OUT: ReadonlySet<EvidenceEvent["k"]> = new Set(["tutor", "teachback"]);

export function evidenceForParent(events: readonly EvidenceEvent[]): EvidenceEvent[] {
  return events
    .filter((e) => !LEFT_OUT.has(e.k) && !(e.k === "answer" && e.src === "homework"))
    .map((e) => (e.k === "summary" ? { ...e, tutor: 0, teachback: 0 } : e));
}

/** Each part named, so a new part of the profile stays out until somebody decides a parent may have it. */
export function profileForParent(p: StudentProfile): Partial<StudentProfile> {
  return {
    preferredName: p.preferredName,
    ageBand: p.ageBand,
    educationLevel: p.educationLevel,
    classLevel: p.classLevel,
    examTargets: p.examTargets,
    selectedSubjectIds: p.selectedSubjectIds,
    goal: p.goal,
    onboarded: p.onboarded,
    xp: p.xp,
    streak: p.streak,
    lastActiveDate: p.lastActiveDate,
    mastery: p.mastery,
    lastVisited: p.lastVisited,
    topicPracticeBest: p.topicPracticeBest,
    answeredQuestionIds: p.answeredQuestionIds,
    visitedSubtopicIds: p.visitedSubtopicIds,
    studyMinutes: p.studyMinutes,
    lastStudiedAt: p.lastStudiedAt,
    activity: p.activity,
    accessibilityPreferences: p.accessibilityPreferences,
    preferences: p.preferences,
    utme: p.utme,
    ssce: p.ssce,
    igcse: p.igcse,
    mistakes: p.mistakes,
    planner: p.planner,
    school: p.school,
    teachBack: p.teachBack,
    imports: p.imports,
    termResults: p.termResults,
    misconceptions: p.misconceptions,
    labs: p.labs,
    challenges: p.challenges,
    arena: p.arena,
    constructions: p.constructions,
    placement: p.placement,
  };
}

export async function collectForParent({ id, profile, account }: Child): Promise<Record<keyof ExportPayload, unknown>> {
  const [evidence, utme, ssce, igcse, classes] = await Promise.all([readEvidence(id), listMocks(id), listSsceMocks(id), listIgcsePapers(id), myClasses(id)]);
  return {
    profile: profileForParent(await withCopies(id, profile)),
    evidence: evidenceForParent(evidence),
    materials: [],
    sessions: { "utme-mocks": utme, "ssce-mocks": ssce, "teach-back": [], homework: [], "igcse-papers": igcse },
    account: { kind: account.kind, signInName: account.signInName, createdAt: account.createdAt },
    viva: [],
    boards: [],
    classes: classes.map(({ face, joinedAs, tests }) => ({
      name: face.name,
      teacher: face.teacher,
      school: face.school,
      joinedAs,
      tests: tests.flatMap((t) => (t.score ? [{ title: t.title, subject: t.subject, closedAt: t.closesAt, right: t.score.right, total: t.score.total }] : [])),
    })),
  };
}

export async function parentDownload(child: Child, now = new Date()): Promise<{ bytes: Buffer; fileName: string } | null> {
  const checked = migratePayload(CURRENT_EXPORT_VERSION, await collectForParent(child));
  if (!checked.ok) {
    console.error("[family] a child's download did not pass the file's own check; nothing was sent");
    return null;
  }
  return { bytes: await encodeExport(checked.payload, { appVersion: APP_VERSION, now }), fileName: fileNameFor(checked.payload.profile.preferredName, now.toISOString()) };
}
