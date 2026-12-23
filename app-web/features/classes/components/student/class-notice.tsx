import Link from "next/link";
import { ChalkboardTeacher } from "@phosphor-icons/react/dist/ssr";
import { plural } from "@/lib/domain/classes/labels";
import type { TestCard } from "@/lib/domain/classes/notice";
import { whenWords } from "@/lib/domain/classes/schedule";
import { RefreshAt } from "../refresh-at";

function say(t: TestCard, now: number): { line: string; action: string | null } {
  if (t.score) return { line: `You got ${t.score.right} of ${t.score.total}. See which ones you missed, and why.`, action: "See my result" };
  if (t.mine === "working" && t.moreTimeUntil) return { line: `Your teacher gave you more time, until ${whenWords(t.moreTimeUntil, now)}. Your answers are still there.`, action: "Carry on" };
  if (t.mine === "working") return { line: `You've started this one and the clock is running. It closes ${whenWords(t.closesAt, now)}.`, action: "Carry on" };
  if (t.state === "scheduled") return { line: `Opens ${whenWords(t.opensAt, now)}: ${plural(t.questions, "question")} in ${t.minutes} minutes.`, action: null };
  if (t.moreTimeUntil) return { line: `Your teacher has given you until ${whenWords(t.moreTimeUntil, now)} to take this: ${plural(t.questions, "question")} in ${t.minutes} minutes.`, action: "Take the test" };
  return { line: `${plural(t.questions, "question")} in ${t.minutes} minutes. Closes ${whenWords(t.closesAt, now)}.`, action: "Take the test" };
}

/** Home's line about a class test: open, coming, or just marked. */
export function ClassNotice({ notice, now }: { notice: TestCard; now: number }) {
  const { line, action } = say(notice, now);
  return (
    <section className="cls-notice" aria-labelledby="class-notice-title">
      {notice.state === "scheduled" && <RefreshAt at={Date.parse(notice.opensAt)} now={now} />}
      <ChalkboardTeacher size={28} weight="duotone" aria-hidden />
      <div>
        <h2 id="class-notice-title">
          {notice.score ? "Your class test result" : "Class test"}: {notice.title}
        </h2>
        <p>{line}</p>
      </div>
      {action ? (
        <Link className="btn btn--primary" href={`/classes/tests/${notice.id}`}>
          {action}
        </Link>
      ) : (
        <Link className="btn btn--secondary" href="/classes">
          My classes
        </Link>
      )}
    </section>
  );
}
