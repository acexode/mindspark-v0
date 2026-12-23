import Link from "next/link";
import { CaretRight } from "@phosphor-icons/react/dist/ssr";
import { plural } from "@/lib/domain/classes/labels";
import { waitingUntil } from "@/lib/domain/classes/extra-time";
import { clockWords, whenWords } from "@/lib/domain/classes/schedule";
import type { NoticeLine } from "@/lib/server/classes/home";
import { StateTag } from "./state-tag";

function words({ test, state, handedIn, students, average, working }: NoticeLine, now: number): string {
  if (state === "draft") return "Not set yet. Check the questions, then choose when it opens.";
  if (state === "scheduled") return `Opens ${whenWords(test.opensAt, now)}, closes ${whenWords(test.closesAt, now)}`;
  const still = working > 0 ? ` ${working} still working in extra time.` : "";
  if (state === "closed") return average === null ? (still ? `Closed.${still}` : "Closed. Nobody took it.") : `${handedIn} of ${students} took it. Class average ${average}%.${still}`;
  const waiting = waitingUntil(test, now);
  if (waiting) return `Closed, with extra time running until ${clockWords(new Date(waiting).toISOString())}. Results come after.`;
  return `${handedIn} of ${plural(students, "student")} handed in. Closes ${whenWords(test.closesAt, now)}.`;
}

/** Tests that want something from the teacher today. */
export function Notices({ notices, now }: { notices: NoticeLine[]; now: number }) {
  if (notices.length === 0) return null;
  return (
    <section className="tch-section" aria-labelledby="notices-title">
      <h2 id="notices-title">Tests this week</h2>
      <ul className="tch-notices">
        {notices.map((n) => (
          <li key={n.test.id}>
            <Link href={`/teach/classes/${n.test.classId}/tests/${n.test.id}`} data-state={n.state}>
              <StateTag state={n.state} />
              <span className="tch-notices__what">
                <b>{n.test.title}</b>
                <span>{n.className}</span>
              </span>
              <span className="tch-notices__words">{words(n, now)}</span>
              <CaretRight size={16} weight="bold" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
