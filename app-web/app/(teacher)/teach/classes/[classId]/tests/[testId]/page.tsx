import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { AddTime } from "@/features/classes/components/teacher/add-time";
import { DeleteTestButton, TestControls } from "@/features/classes/components/teacher/test-controls";
import { LiveView } from "@/features/classes/components/teacher/live-view";
import { QuestionList } from "@/features/classes/components/teacher/question-list";
import { ResultsSheet } from "@/features/classes/components/teacher/results-sheet";
import { runningWords } from "@/features/classes/components/teacher/running-words";
import { StateTag } from "@/features/classes/components/teacher/state-tag";
import { WhenPanel } from "@/features/classes/components/teacher/when-panel";
import { RefreshAt } from "@/features/classes/components/refresh-at";
import { PrintButton } from "@/features/revision/components/print-button";
import { getSubject } from "@/lib/content/loader";
import { canReopen, extraOf, waitingUntil } from "@/lib/domain/classes/extra-time";
import { plural } from "@/lib/domain/classes/labels";
import { GRACE_MS, resultsAt, testState, whenWords } from "@/lib/domain/classes/schedule";
import { schoolOf } from "@/lib/server/classes/access";
import { questionsFor } from "@/lib/server/classes/bank";
import { requireTeacher } from "@/lib/server/classes/require-teacher";
import { misconceptionName, testProgress, testResults, topicName } from "@/lib/server/classes/results";
import { classRepo } from "@/lib/server/classes/store";
import { testFor } from "@/lib/server/classes/teacher";

export const metadata = { title: "Class test — Mindspark" };

interface Props {
  params: Promise<{ classId: string; testId: string }>;
  searchParams: Promise<{ view?: string }>;
}

export default async function TeacherTestPage({ params, searchParams }: Props) {
  const teacher = await requireTeacher();
  const { classId, testId } = await params;
  const found = await testFor(teacher.id, testId);
  if (!found || found.room.id !== classId) notFound();
  const { room, test } = found;
  const now = Date.now();
  const state = testState(test, now);
  const subject = getSubject(test.subjectId)?.name ?? "";
  const here = `/teach/classes/${classId}/tests/${testId}`;
  const back = (
    <Link href={`/teach/classes/${classId}`} className="tch-back no-print">
      <CaretLeft size={14} weight="bold" aria-hidden /> {room.name}
    </Link>
  );

  if (state === "closed") {
    const [{ questions, analysis }, rows] = await Promise.all([testResults(test, now), testProgress(test, now)]);
    const nextEnd = analysis.working[0]?.until;
    const topicNames = Object.fromEntries([...new Set(questions.map((q) => q.subtopicId))].map((id) => [id, topicName(id)]));
    const ideas = Object.fromEntries(analysis.missed.flatMap((q) => (q.topWrong?.misconceptionId ? [[q.topWrong.misconceptionId, misconceptionName(q.topWrong.misconceptionId) ?? ""]] : [])).filter(([, name]) => name));
    const showQuestions = (await searchParams).view === "questions";
    return (
      <section className="page tch">
        {back}
        {nextEnd && <RefreshAt at={Date.parse(nextEnd) + GRACE_MS} now={now} />}
        <div className="rpt-toolbar no-print">
          <nav className="rpt-toggle" aria-label="View">
            <Link href={here} aria-current={showQuestions ? undefined : "page"}>
              Results
            </Link>
            <Link href={`${here}?view=questions`} aria-current={showQuestions ? "page" : undefined}>
              Questions
            </Link>
          </nav>
          <div className="tch-actions">
            {!showQuestions && canReopen(test, now) && rows.some((r) => r.ranOut || r.state !== "handed-in") && <AddTime test={{ id: test.id, minutes: test.minutes, closesAt: test.closesAt, extra: extraOf(test).minutes, times: extraOf(test).times }} mode="closed" initial={rows} now={now} />}
            {!showQuestions && <PrintButton label="Print results" />}
            <DeleteTestButton testId={test.id} title={test.title} taken={analysis.students.length} />
          </div>
        </div>
        {showQuestions ? (
          <>
            <header className="tch-head">
              <h1>{test.title}</h1>
            </header>
            <QuestionList testId={test.id} questions={questions} topicNames={topicNames} results={analysis.questions} />
          </>
        ) : (
          <ResultsSheet room={room} test={test} subject={subject} school={await schoolOf(room, teacher)} questions={questions} analysis={analysis} topicNames={topicNames} ideas={ideas} questionsHref={`${here}?view=questions`} />
        )}
      </section>
    );
  }

  const questions = questionsFor(test.questionIds);
  const topicNames = Object.fromEntries([...new Set(questions.map((q) => q.subtopicId))].map((id) => [id, topicName(id)]));
  const running = state === "open" || state === "closing";
  const rows = running ? await testProgress(test, now) : [];
  const waiting = waitingUntil(test, now);
  const students = running ? 0 : (await classRepo().membersOf([room.id])).length;
  return (
    <section className="page tch">
      {back}
      <header className="tch-head">
        <div>
          <StateTag state={state} />
          <h1>{test.title}</h1>
          <p>
            {subject} · {plural(questions.length, "question")}
            {state !== "draft" && ` in ${test.minutes} minutes`}
          </p>
        </div>
        {state === "draft" && <DeleteTestButton testId={test.id} title={test.title} taken={0} draft />}
      </header>

      {state === "draft" && (
        <div className="tch-draft">
          <div>
            <p className="tch-draft__say">Read them through as your students will. Swap any you don&apos;t want for another on the same topic. Each student gets them in a different order.</p>
            <QuestionList testId={test.id} questions={questions} topicNames={topicNames} canSwap />
          </div>
          <aside className="tch-side" aria-label="When this test runs">
            <WhenPanel testId={test.id} suggested={test.minutes} now={now} students={students} />
          </aside>
        </div>
      )}

      {state !== "draft" && (
        <>
          <RefreshAt at={state === "scheduled" ? Date.parse(test.opensAt) : resultsAt(test)} now={now} />
          <TestControls
            testId={test.id}
            state={state}
            waiting={waiting !== null}
            words={
              state === "scheduled"
                ? `Opens ${whenWords(test.opensAt, now)} and closes ${whenWords(test.closesAt, now)}. ${plural(students, "student")} will see it in Classes and on their home page.`
                : runningWords(test, rows, now)
            }
          >
            <AddTime test={{ id: test.id, minutes: test.minutes, closesAt: test.closesAt, extra: extraOf(test).minutes, times: extraOf(test).times }} mode={state === "open" ? "open" : "waiting"} initial={rows} now={now} />
          </TestControls>
          {running && <LiveView testId={test.id} times={extraOf(test).times} initial={rows} />}
          <details className="tch-fold" open={state === "scheduled"}>
            <summary>The questions and answers</summary>
            <QuestionList testId={test.id} questions={questions} topicNames={topicNames} />
          </details>
        </>
      )}
    </section>
  );
}
