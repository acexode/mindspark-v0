import Link from "next/link";

/** The notebook's two views: single questions to put right, and the patterns behind them. */
export function NotebookTabs({ active, patternsDue = 0 }: { active: "questions" | "patterns"; patternsDue?: number }) {
  return (
    <nav className="pt-tabs" aria-label="Mistakes notebook">
      <Link href="/mistakes" className="pt-tabs__tab" aria-current={active === "questions" ? "page" : undefined}>
        Questions
      </Link>
      <Link href="/mistakes/patterns" className="pt-tabs__tab" aria-current={active === "patterns" ? "page" : undefined}>
        Patterns
        {patternsDue > 0 && (
          <span className="pt-tabs__count" aria-label={`${patternsDue} to do`}>
            {patternsDue}
          </span>
        )}
      </Link>
    </nav>
  );
}
