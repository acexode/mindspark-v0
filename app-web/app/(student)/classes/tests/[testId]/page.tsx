import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { RefreshAt } from "@/features/classes/components/refresh-at";
import { ClassesGate } from "@/features/classes/components/student/classes-gate";
import { StartButton } from "@/features/classes/components/student/start-button";
import { WaitForTime } from "@/features/classes/components/student/wait-for-time";
import { TestReview } from "@/features/classes/components/student/test-review";
import { plural } from "@/lib/domain/classes/labels";
import { whenWords } from "@/lib/domain/classes/schedule";
import { classStudentAccess } from "@/lib/server/classes/access";
import { countClosedTests } from "@/lib/server/classes/settle";
import { runningPaper, testPage } from "@/lib/server/classes/sitting";

export const metadata = { title: "Class test — Mindspark" };

/** A test's front page: what it is before, "handed in" while others work, and the marked paper once it has closed. */
export default async function ClassTestPage({ params }: { params: Promise<{ testId: string }> }) {
  const access = await classStudentAccess();
  if (!access.ok) return <ClassesGate />;
  const { testId } = await params;
  const now = Date.now();
  await countClosedTests(access.profileId, now);
  const page = await testPage(access.profileId, testId, now);
  if (!page) notFound();
  const { card, className, review } = page;
  if (card.mine === "working" && (await runningPaper(access.profileId, testId, now))) redirect(`/classes/tests/${testId}/sit`);

  const back = (
    <Link href={`/classes/${card.classId}`} className="tch-back">
      <CaretLeft size={14} weight="bold" aria-hidden /> {className}
    </Link>
  );
  if (review && card.score) {
    return (
      <section className="page cls">
        {back}
        <TestReview card={card} review={review} />
      </section>
    );
  }

  const open = card.state === "open";
  // Someone cut off, or who missed it, may be given time while they sit looking at this page.
  const mayGetTime = card.mine === "missed" || (card.mine === "handed-in" && card.ranOut);
  return (
    <section className="page cls">
      {back}
      {card.state !== "closed" && <RefreshAt at={card.state === "scheduled" ? Date.parse(card.opensAt) : Date.parse(card.resultsAt)} now={now} />}
      {mayGetTime && now - Date.parse(card.closesAt) < 6 * 60 * 60_000 && <WaitForTime testId={card.id} />}
      <div className="cls-front">
        <p>{card.subject}</p>
        <h1>{card.title}</h1>
        {card.state === "closed" ? (
          <p>This test closed {whenWords(card.closesAt, now)}, and you didn&apos;t take it. If something stopped you, tell your teacher.</p>
        ) : card.mine === "handed-in" ? (
          <>
            <p className="cls-front__done">{card.ranOut ? "Time ran out, so what you had saved was handed in." : "You've handed it in."}</p>
            <p>
              {card.ranOut && "If the power or your connection stopped you, tell your teacher. If they give you more time, this page will take you back in. "}
              Your mark, and every question explained, will be here at {whenWords(card.resultsAt, now)}, when the test has closed for everyone.
            </p>
          </>
        ) : card.mine === "missed" ? (
          <p>This test has closed, and you didn&apos;t take it. If something stopped you, tell your teacher.</p>
        ) : (
          <>
            {card.moreTimeUntil && <p className="cls-front__done">Your teacher has given you until {whenWords(card.moreTimeUntil, now)} to take this.</p>}
            <dl>
              <div>
                <dt>Questions</dt>
                <dd className="num">{card.questions}</dd>
              </div>
              <div>
                <dt>Minutes</dt>
                <dd className="num">{card.minutes}</dd>
              </div>
              <div>
                <dt>{card.state === "scheduled" ? "Opens" : "Closes"}</dt>
                <dd>{whenWords(card.state === "scheduled" ? card.opensAt : card.closesAt, now)}</dd>
              </div>
            </dl>
            <ul>
              <li>You have one try. The clock starts when you do, and keeps going if you leave the page.</li>
              <li>Answers save as you go, so a lost connection won&apos;t lose them.</li>
              <li>A wrong answer costs nothing, so answer all {plural(card.questions, "question")}.</li>
              <li>You see your mark once the test has closed for everyone.</li>
            </ul>
            {Date.parse(card.closesAt) - now < card.minutes * 60_000 && open && <p className="banner banner--warning">It closes {whenWords(card.closesAt, now)}, so you would have less than the full {card.minutes} minutes.</p>}
            {open ? <StartButton testId={card.id} /> : <p className="cls-front__done">It opens {whenWords(card.opensAt, now)}. This page will let you in then.</p>}
          </>
        )}
      </div>
    </section>
  );
}
