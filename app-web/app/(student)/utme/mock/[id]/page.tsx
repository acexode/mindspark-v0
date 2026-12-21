import { notFound, redirect } from "next/navigation";
import { MockExam } from "@/features/utme/components/exam/mock-exam";
import { markMockView, saveMockProgress, submitMock } from "@/features/utme/server/mock-actions";
import { utmeAccess } from "@/lib/server/utme/access";
import { publicQuestions } from "@/lib/server/utme/bank";
import { getMock, GRACE_MS } from "@/lib/server/utme/mock-store";
import { subjectMeta } from "@/lib/server/utme/service";

export const metadata = { title: "Mock exam — Mindspark" };

const TITLES = { full: "Full UTME mock", subject: "Subject mock", diagnostic: "Diagnostic" } as const;

export default async function MockExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await utmeAccess();
  if (!access.ok) redirect("/utme");
  const session = await getMock(access.profileId, id);
  if (!session) notFound();
  if (session.submittedAt || Date.now() > Date.parse(session.deadline) + GRACE_MS) {
    if (!session.submittedAt) redirect(`/utme/mock/${id}/review?expired=1`);
    redirect(`/utme/mock/${id}/review`);
  }

  const sections = session.sections.map((s) => {
    const { questions, passages } = publicQuestions(s.questionIds);
    return { ...subjectMeta(s.subjectId), questions, passages };
  });

  return (
    <MockExam
      id={session.id}
      title={TITLES[session.kind]}
      examName="the UTME"
      save={saveMockProgress}
      submit={submitMock}
      view={markMockView}
      reviewHref={`/utme/mock/${id}/review`}
      candidate={access.profile.preferredName}
      sections={sections}
      deadline={session.deadline}
      serverNow={new Date().toISOString()}
      initialAnswers={session.answers}
      initialFlagged={session.flagged}
    />
  );
}
