"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ClockClockwise, X } from "@phosphor-icons/react";
import { MockExam } from "@/features/utme/components/exam/mock-exam";
import { handInTest, myTestTime, saveTest, testTimeUp } from "@/features/classes/server/student-actions";
import { plural } from "@/lib/domain/classes/labels";
import { clockWords } from "@/lib/domain/classes/schedule";
import type { RunningPaper } from "@/lib/server/classes/sitting";

const CHECK_MS = 20_000;

/** The exam screen on a class test. A teacher can add time or close it early, so it asks now and then how long is left. */
export function ClassExam({ testId, paper, name }: { testId: string; paper: RunningPaper; name: string }) {
  const router = useRouter();
  const done = `/classes/tests/${testId}`;
  const [deadline, setDeadline] = useState(paper.deadline);
  const [notice, setNotice] = useState<string | null>(() => (paper.resumed ? `Your teacher gave you more time. Your answers are still here, and you have until ${clockWords(paper.deadline)}.` : null));
  const known = useRef(paper.deadline);

  const hear = useCallback((next: string) => {
    const added = Math.round((Date.parse(next) - Date.parse(known.current)) / 60_000);
    if (next === known.current) return;
    known.current = next;
    setDeadline(next);
    if (added > 0) setNotice(`Your teacher added ${plural(added, "minute")}. You now have until ${clockWords(next)}.`);
  }, []);

  useEffect(() => {
    const check = async () => {
      const time = await myTestTime(testId).catch(() => null);
      if (!time) return; // No connection: carry on by the clock we have.
      if (time.clock) hear(time.clock.deadline);
      else router.replace(done);
    };
    const timer = window.setInterval(check, CHECK_MS);
    return () => window.clearInterval(timer);
  }, [testId, done, hear, router]);

  const timeUp = useCallback(
    async (id: string, answers: Record<string, string>, flagged: string[]) => {
      const { more } = await testTimeUp(id, answers, flagged);
      if (more) hear(more.deadline);
      return more !== null;
    },
    [hear],
  );

  return (
    <MockExam
      id={testId}
      title={paper.title}
      examName="this test"
      save={saveTest}
      submit={handInTest}
      timeUp={timeUp}
      submitLabel="Hand it in"
      calculator="scientific"
      reviewHref={done}
      candidate={name}
      sections={[{ subjectId: "test", name: paper.subject, accent: paper.accent, questions: paper.questions, passages: {} }]}
      deadline={deadline}
      serverNow={paper.serverNow}
      initialAnswers={paper.answers}
      initialFlagged={paper.flagged}
      notice={
        // Always there, so that a screen reader hears the words arrive.
        <div className="cls-more-time" role="status" data-on={notice !== null || undefined}>
          {notice && (
            <>
              <ClockClockwise size={20} aria-hidden />
              <p>{notice}</p>
              <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label="Hide this message" onClick={() => setNotice(null)}>
                <X size={16} aria-hidden />
              </button>
            </>
          )}
        </div>
      }
    />
  );
}
