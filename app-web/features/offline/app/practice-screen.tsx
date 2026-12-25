"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PublicQuestion } from "@/lib/content/schema";
import { QuestionCardView, type CardAnswer, type CardResult } from "@/features/practice/components/question-card-view";
import { WithPassage } from "@/features/practice/components/with-passage";
import { usePracticeRun } from "@/features/practice/use-practice-run";
import type { AnswerContext } from "@/features/learning/server/answer-actions";
import { addressOf } from "@/lib/domain/offline/address";
import { checkpointScore } from "@/lib/domain/offline/checkpoint";
import { isUniversity, practicePool, questionsOf, withoutKey } from "@/lib/domain/offline/study";
import type { OfflinePack } from "@/lib/domain/offline/types";
import { experienceForLevel } from "@/lib/domain/student/experience";
import { practised, record } from "../device";
import { markHere } from "./mark";
import { OfflineLink, useScreen } from "./navigation";
import { PracticeSummary } from "./practice-summary";

/** Practice from a saved topic. A new round starts fresh, with whatever has not been answered here yet. */
export function PracticeScreen({ pack, lesson }: { pack: OfflinePack; lesson: string | null }) {
  const [round, setRound] = useState(1);
  const [questions, setQuestions] = useState<PublicQuestion[] | null>(null);

  useEffect(() => {
    let live = true;
    setQuestions(null);
    practised(pack.id)
      .catch(() => [])
      .then((seen) => {
        if (live) setQuestions(practicePool(pack, lesson, seen).questions.map(withoutKey));
      });
    return () => {
      live = false;
    };
    // The pack is the same while its version is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pack.id, pack.version, lesson, round]);

  if (!questions) return <div className="page" aria-busy="true" />;
  return <Round key={round} pack={pack} lesson={lesson} questions={questions} onAgain={() => setRound((n) => n + 1)} />;
}

function Round({ pack, lesson, questions, onAgain }: { pack: OfflinePack; lesson: string | null; questions: PublicQuestion[]; onAgain: () => void }) {
  const place = pack.lessons.find((entry) => entry.slug === lesson);
  const title = place?.name ?? pack.topic.name;
  const at = { subject: pack.subject.slug, topic: pack.topic.slug };
  const run = usePracticeRun<PublicQuestion, CardResult>(questions, experienceForLevel(isUniversity(pack.subject.id) ? "undergraduate" : "secondary").practiceSessionLength);
  const heading = useScreen<HTMLHeadingElement>(run.finished ? `${title}: done` : `Practise ${title}`);
  const [session] = useState(() => crypto.randomUUID());
  const marks = useRef<Record<string, boolean>>({});

  const submit = useCallback(
    async (id: string, answer: CardAnswer, context: AnswerContext) => {
      const result = await markHere(pack, id, answer, context, session);
      if (!("error" in result)) marks.current[id] = result.correct;
      return result;
    },
    [pack, session],
  );

  // A whole-topic practice can open the next topic. This device opens it now by the server's own rule; the server decides.
  const [passed, setPassed] = useState<boolean | null>(null);
  const closed = useRef(false);
  const whole = lesson === null;
  useEffect(() => {
    if (!run.finished || closed.current || !whole || run.marked === 0) return;
    closed.current = true;
    const score = checkpointScore(pack.id, marks.current, (subtopicId) => questionsOf(pack, subtopicId).length);
    void record({ k: "finished", topic: pack.id, session })
      .catch(() => {})
      .then(() => setPassed(pack.passMark === null || score === null ? null : score >= pack.passMark));
  }, [run.finished, run.marked, whole, pack, session]);

  const passages = useMemo(() => pack.passages, [pack]);

  if (questions.length === 0)
    return (
      <section className="page ofl-page">
        <header className="ofl-head">
          <h1 ref={heading} tabIndex={-1}>
            No questions here yet
          </h1>
          <p>There is nothing to practise in {title} without a connection.</p>
          <div className="header-actions">
            <OfflineLink className="primary-action" href={addressOf({ kind: "topic", ...at })}>
              Back to {pack.topic.name}
            </OfflineLink>
          </div>
        </header>
      </section>
    );

  return (
    <div className="page ofl-practice" style={{ ["--accent" as string]: pack.subject.accentColor }}>
      {run.finished ? (
        <PracticeSummary heading={heading} pack={pack} title={title} correct={run.correct} marked={run.marked} accuracy={run.accuracy} whole={whole} passed={passed} onAgain={onAgain} />
      ) : (
        run.current && (
          <section className="practice-session">
            <header className="practice-header">
              <div>
                <span className="eyebrow">
                  {pack.subject.name} {"\u00b7"} {pack.topic.name}
                </span>
                <h1 ref={heading} tabIndex={-1}>
                  {title}
                </h1>
              </div>
              <div className="practice-counter">
                <span>
                  Question {run.number} of {run.total} {"\u00b7"} Difficulty {run.difficulty}
                </span>
                <OfflineLink href={addressOf({ kind: "topic", ...at })}>Leave practice</OfflineLink>
              </div>
            </header>

            <WithPassage question={run.current} passages={passages}>
              <QuestionCardView key={run.current.id} question={run.current} submit={submit} onAnswered={run.answered} />
            </WithPassage>

            {run.answeredCurrent && (
              <button type="button" className="primary-action" onClick={run.next}>
                {run.number >= run.total ? "Finish session" : "Next question"}
              </button>
            )}
          </section>
        )
      )}
    </div>
  );
}
