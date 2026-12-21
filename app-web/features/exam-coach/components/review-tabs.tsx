import Link from "next/link";

interface Props {
  /** The review page, without a query. */
  href: string;
  current: "results" | "coach";
  /** Findings to fix, shown beside "Coach" so the tab says why it is worth opening. */
  findings: number;
}

/** Results and Coach are two views of one review page, kept in the URL so each can be linked and reloaded. */
export function ReviewTabs({ href, current, findings }: Props) {
  return (
    <nav className="segmented coach-tabs" aria-label="Review">
      <Link className="segmented__btn" href={href} aria-current={current === "results" ? "page" : undefined} scroll={false}>
        Results
      </Link>
      <Link className="segmented__btn" href={`${href}?tab=coach`} aria-current={current === "coach" ? "page" : undefined} scroll={false}>
        Coach
        {findings > 0 && <span className="coach-tabs__count num">{findings}</span>}
      </Link>
    </nav>
  );
}
