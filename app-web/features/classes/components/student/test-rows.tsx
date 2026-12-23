import Link from "next/link";
import { CaretRight } from "@phosphor-icons/react/dist/ssr";
import { plural } from "@/lib/domain/classes/labels";
import type { TestCard } from "@/lib/domain/classes/notice";
import { dayWords, whenWords } from "@/lib/domain/classes/schedule";

function words(t: TestCard, now: number): { line: string; action: string } {
  const size = `${plural(t.questions, "question")}, ${t.minutes} minutes`;
  if (t.state === "scheduled") return { line: `${size}. Opens ${whenWords(t.opensAt, now)}.`, action: "Not open yet" };
  if (t.state === "closed") {
    if (t.score) return { line: `Closed ${dayWords(t.closesAt)}`, action: `${t.score.right} of ${t.score.total}` };
    return { line: `Closed ${dayWords(t.closesAt)}`, action: "Not taken" };
  }
  if (t.mine === "handed-in") return { line: `Handed in. Your mark appears after ${whenWords(t.resultsAt, now)}.`, action: "Handed in" };
  if (t.mine === "working" && t.moreTimeUntil) return { line: `Your teacher gave you more time, until ${whenWords(t.moreTimeUntil, now)}.`, action: "Carry on" };
  if (t.mine === "working") return { line: `The clock is running. Closes ${whenWords(t.closesAt, now)}.`, action: "Carry on" };
  return { line: `${size}. Closes ${whenWords(t.closesAt, now)}.`, action: "Take the test" };
}

export function TestRows({ tests, now }: { tests: TestCard[]; now: number }) {
  return (
    <ul className="cls-tests">
      {tests.map((t) => {
        const { line, action } = words(t, now);
        const live = t.state === "open" && t.mine !== "handed-in";
        return (
          <li key={t.id}>
            <Link href={`/classes/tests/${t.id}`} data-live={live || undefined}>
              <span className="cls-tests__what">
                <b>{t.title}</b>
                <span>{line}</span>
              </span>
              <span className="cls-tests__do" data-quiet={action === "Not taken" || action === "Not open yet" || undefined}>
                {action}
              </span>
              <CaretRight size={16} weight="bold" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
