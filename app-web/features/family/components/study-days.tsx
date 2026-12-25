import { dayWords } from "@/lib/domain/family/words";
import type { ChildView } from "@/lib/server/family/view";

const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

/** Four weeks as a small calendar. The sentence says it all; the picture only shows the rhythm. */
export function StudyDays({ days, name }: { days: NonNullable<ChildView["days"]>; name: string }) {
  const from = days.cells[0]!.date;
  return (
    <section className="fam-section">
      <h2>Study days</h2>
      <p>{days.studied === 0 ? `No study here since ${dayWords(from)}.` : `${name} studied on ${days.studied} of the ${days.of} days since ${dayWords(from)}.`}</p>
      <div className="fam-days" aria-hidden>
        {LETTERS.map((l, i) => (
          <i key={i}>{l}</i>
        ))}
        {days.cells.map((c, i) => (
          <span key={c.date || i} data-state={c.future ? "future" : c.studied ? "on" : "off"}>
            {c.date ? Number(c.date.slice(8)) : ""}
          </span>
        ))}
      </div>
    </section>
  );
}
