"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { MockExam } from "@/features/utme/components/exam/mock-exam";
import { handInTest, saveTest, testStillOpen } from "@/features/classes/server/student-actions";
import type { RunningPaper } from "@/lib/server/classes/sitting";

const CHECK_MS = 30_000;

/** The exam screen on a class test. A teacher can close one early, so it asks now and then whether it is still open. */
export function ClassExam({ testId, paper, name }: { testId: string; paper: RunningPaper; name: string }) {
  const router = useRouter();
  const done = `/classes/tests/${testId}`;
  useEffect(() => {
    const timer = window.setInterval(async () => {
      const open = await testStillOpen(testId).catch(() => true);
      if (!open) router.replace(done);
    }, CHECK_MS);
    return () => window.clearInterval(timer);
  }, [testId, done, router]);

  return (
    <MockExam
      id={testId}
      title={paper.title}
      examName="this test"
      save={saveTest}
      submit={handInTest}
      submitLabel="Hand it in"
      reviewHref={done}
      candidate={name}
      sections={[{ subjectId: "test", name: paper.subject, accent: paper.accent, questions: paper.questions, passages: {} }]}
      deadline={paper.deadline}
      serverNow={paper.serverNow}
      initialAnswers={paper.answers}
      initialFlagged={paper.flagged}
    />
  );
}
