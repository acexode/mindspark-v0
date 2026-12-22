import Link from "next/link";
import type { Route } from "next";
import type { MapCluster } from "@/lib/domain/knowledge-graph/map-view";

/**
 * The whole subject in miniature when the map shows one topic at a time: a tile per topic, a mark per
 * subtopic coloured by mastery. The topic on the map is outlined; any other opens it.
 */
export function MiniMap({ clusters, focus, hrefs, suffix = "" }: { clusters: MapCluster[]; focus: string | null; hrefs: Record<string, string>; suffix?: string }) {
  return (
    <nav className="kg-mini" aria-label="Topics in this subject">
      <ol>
        {clusters.map((c, i) => {
          const current = c.topicId === focus;
          return (
            <li key={c.topicId}>
              <Link
                href={`${hrefs[c.topicId]}${suffix}` as Route}
                className={`kg-mini__tile ${current ? "is-current" : ""}`}
                aria-current={current ? "page" : undefined}
                aria-label={`${c.name}, ${c.score}% mastery`}
                scroll={false}
              >
                <span className="kg-mini__num" aria-hidden>
                  {i + 1}
                </span>
                <span className="kg-mini__name" aria-hidden>
                  {c.name}
                </span>
                <span className="kg-mini__marks" aria-hidden>
                  {c.states.map((s, j) => (
                    <span key={j} className={`is-${s.replace("_", "-")}`} />
                  ))}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
