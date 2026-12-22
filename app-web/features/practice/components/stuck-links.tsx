import Link from "next/link";
import type { Route } from "next";
import { Lifebuoy } from "@phosphor-icons/react";
import { STUCK_BELOW } from "@/lib/domain/knowledge-graph/root-causes";

/** After a practice set: Why am I stuck? for the (at most two) subtopics the session left weakest. */
export function StuckLinks({ latest, links }: { latest: Record<string, number>; links?: Record<string, { name: string; href: string }> }) {
  if (!links) return null;
  const weak = Object.entries(latest)
    .filter(([id, score]) => links[id] && score < STUCK_BELOW)
    .sort((a, b) => a[1] - b[1])
    .slice(0, 2);
  if (weak.length === 0) return null;
  return (
    <div className="stuck-links">
      <p>Still finding this hard? Something earlier may be in the way.</p>
      <ul>
        {weak.map(([id]) => (
          <li key={id}>
            <Link href={links[id].href as Route}>
              <Lifebuoy size={16} weight="duotone" aria-hidden />
              Why am I stuck on {links[id].name}?
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
