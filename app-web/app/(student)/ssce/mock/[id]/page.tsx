import { notFound, redirect } from "next/navigation";
import { MockExam } from "@/features/utme/components/exam/mock-exam";
import { markSsceMockView, saveSsceMockProgress, submitSsceMock } from "@/features/ssce/server/mock-actions";
import { ssceSubject } from "@/lib/content/ssce";
import { ssceAccess } from "@/lib/server/ssce/access";
import { publicSsceQuestions } from "@/lib/server/ssce/bank";
import { getSsceMock, GRACE_MS } from "@/lib/server/ssce/mock-store";
import { ssceSubjectMeta } from "@/lib/server/ssce/service";

export const metadata = { title: "Objective paper — Mindspark" };

export default async function SsceMockPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await ssceAccess();
  if (!access.ok) redirect("/ssce");
  const session = await getSsceMock(access.profileId, id);
  if (!session) notFound();
  if (session.submittedAt || Date.now() > Date.parse(session.deadline) + GRACE_MS) redirect(`/ssce/mock/${id}/review`);

  const sections = session.sections.flatMap((s) => {
    const exam = ssceSubject(s.subjectId);
    if (!exam) return [];
    const meta = ssceSubjectMeta(exam);
    return [{ subjectId: s.subjectId, name: meta.name, accent: meta.accent, ...publicSsceQuestions(s.questionIds) }];
  });
  if (sections.length === 0) notFound();
  const exam = ssceSubject(session.sections[0].subjectId);

  return (
    <MockExam
      id={session.id}
      title={`${sections[0].name} · ${exam?.objective.paper ?? "Objective"}`}
      examName="WAEC or NECO objective papers"
      save={saveSsceMockProgress}
      submit={submitSsceMock}
      view={markSsceMockView}
      calculator="scientific"
      reviewHref={`/ssce/mock/${id}/review`}
      candidate={access.profile.preferredName}
      sections={sections}
      deadline={session.deadline}
      serverNow={new Date().toISOString()}
      initialAnswers={session.answers}
      initialFlagged={session.flagged}
    />
  );
}
