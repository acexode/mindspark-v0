import type { Route } from "next";
import Link from "next/link";
import type { PastPaper } from "@/lib/server/igcse/view";

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

function stateOf(p: PastPaper): { words: string; href: string; action: string } {
  if (!p.tally) return p.printed ? { words: "Printed, not marked yet", href: `/igcse/paper/${p.id}/print`, action: "Open" } : { words: "Time ran out", href: `/igcse/paper/${p.id}/review`, action: "See my marks" };
  const { computer, ticked, outOf } = p.tally;
  return { words: `${computer + ticked} of ${outOf} marks${ticked > 0 ? `, ${ticked} you ticked` : ""}`, href: `/igcse/paper/${p.id}/review`, action: p.finished ? "Look back" : "Finish marking" };
}

export function PastPapers({ papers }: { papers: PastPaper[] }) {
  return (
    <ul className="ig-past">
      {papers.map((p) => {
        const { words, href, action } = stateOf(p);
        return (
          <li key={p.id}>
            <b>{p.name}</b>
            <time dateTime={p.at}>{DAY.format(new Date(p.at))}</time>
            <span>{words}</span>
            {p.open && (
              <Link href={href as Route} aria-label={`${action}: ${p.name}, ${DAY.format(new Date(p.at))}`}>
                {action}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
