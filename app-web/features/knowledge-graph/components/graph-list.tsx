import Link from "next/link";
import type { Route } from "next";
import { masteryLabel } from "@/components/ui/mastery-badge";
import type { ListGroup } from "@/lib/domain/knowledge-graph/list-view";

/**
 * The map as an indented list, topic by topic: "Linear equations, 38%, needs Algebra basics".
 * Screen readers get this one; it is also the phone default when the map would be cramped.
 */
export function GraphList({
  groups,
  hrefs,
  courseOrder,
  headingLevel = 3,
}: {
  groups: ListGroup[];
  hrefs: Record<string, string>;
  courseOrder: boolean;
  headingLevel?: 3 | 4;
}) {
  const Heading = headingLevel === 3 ? "h3" : "h4";
  return (
    <div className="kg-list">
      {groups.map((group) => (
        <section key={group.topicId} className="kg-list__group" aria-label={group.name}>
          <Heading className="kg-list__topic">{group.name}</Heading>
          <ul>
            {group.items.map((item) => {
              return (
                <li key={item.id} className={`kg-list__item is-${item.placedPast ? "placed" : item.state.replace("_", "-")}`}>
                  <span className="kg-list__dot" aria-hidden />
                  <div className="kg-list__body">
                    <span className="kg-list__line">
                      {hrefs[item.id] ? (
                        <Link href={hrefs[item.id] as Route} aria-label={item.text}>
                          {item.name}
                        </Link>
                      ) : (
                        <>
                          <strong aria-hidden>{item.name}</strong>
                          <span className="sr-only">{item.text}</span>
                        </>
                      )}
                      <span aria-hidden className="kg-list__score">{item.started ? `${item.score}% · ${masteryLabel(item.state)}` : item.placedPast ? "Placed past" : "Not started"}</span>
                    </span>
                    {item.needs.length > 0 && (
                      <span aria-hidden className="kg-list__needs">
                        {courseOrder ? "After " : "Needs "}
                        {item.needs.map((n, i) => (
                          <span key={n.id} className={n.laterInSchool ? "is-later" : undefined}>
                            {i > 0 ? " · " : ""}
                            {n.label}
                            {n.laterInSchool ? " (later in school)" : ""}
                          </span>
                        ))}
                        {courseOrder ? " in course order" : ""}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
