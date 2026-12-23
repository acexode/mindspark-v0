import Link from "next/link";
import type { Route } from "next";

/** The subject page's one line about placement, when there is no offer card: what was decided, and the way back in. */
export function PlacementLine({ slug, placed }: { slug: string; placed: boolean }) {
  return (
    <p className="pl-line">
      {placed ? (
        <>
          Your starting points came from the questions you answered. <Link href={`/placement/${slug}/result` as Route}>See where you start</Link>
        </>
      ) : (
        <>
          Know some of this already? <Link href={`/placement/${slug}` as Route}>Find my place</Link>
        </>
      )}
    </p>
  );
}
