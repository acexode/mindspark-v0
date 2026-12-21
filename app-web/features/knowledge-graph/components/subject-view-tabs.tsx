import Link from "next/link";
import type { Route } from "next";
import { ListNumbers, TreeStructure } from "@phosphor-icons/react/dist/ssr";

/** Outline or Map on a subject page. Links, so each view has its own address and the back button works. */
export function SubjectViewTabs({ subjectSlug, current }: { subjectSlug: string; current: "outline" | "map" }) {
  return (
    <nav className="segmented kg-tabs" aria-label="View">
      <Link className="segmented__btn" href={`/library/${subjectSlug}` as Route} aria-current={current === "outline" ? "page" : undefined} scroll={false}>
        <ListNumbers size={16} weight="bold" aria-hidden /> Outline
      </Link>
      <Link className="segmented__btn" href={`/library/${subjectSlug}?view=map` as Route} aria-current={current === "map" ? "page" : undefined} scroll={false}>
        <TreeStructure size={16} weight="duotone" aria-hidden /> Map
      </Link>
    </nav>
  );
}
