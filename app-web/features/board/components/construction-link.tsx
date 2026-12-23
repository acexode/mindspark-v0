import type { Route } from "next";
import Link from "next/link";
import { ArrowSquareOut, Compass } from "@phosphor-icons/react/dist/ssr";

export interface ConstructionOffer {
  title: string;
  href: string;
}

/**
 * The Board's task for a question about a ruler-and-compasses construction. It opens in a new tab, so a practice set, a
 * typed answer and a running clock stay as they are.
 */
export function ConstructionLink({ construction }: { construction?: ConstructionOffer | null }) {
  if (!construction) return null;
  return (
    <Link className="feedback-lab" href={construction.href as Route} target="_blank">
      <Compass size={18} weight="duotone" aria-hidden />
      <span>
        Construct it yourself: <strong>{construction.title}</strong>
        <span className="sr-only"> (opens in a new tab)</span>
      </span>
      <ArrowSquareOut size={15} aria-hidden />
    </Link>
  );
}
