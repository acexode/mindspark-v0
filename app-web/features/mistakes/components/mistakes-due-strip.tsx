import Link from "next/link";
import { ArrowRight, Notebook } from "@phosphor-icons/react/dist/ssr";

/** The Today/Dashboard entry point. Shown only when something is due, so the page stays calm otherwise. */
export function MistakesDueStrip({ due }: { due: number }) {
  if (due === 0) return null;
  return (
    <Link className="mk-strip" href="/mistakes">
      <span className="mk-strip__icon" aria-hidden>
        <Notebook size={20} weight="duotone" />
      </span>
      <span className="mk-strip__text">
        <strong>
          Mistakes to review: <span className="num">{due}</span>
        </strong>
        <small>Questions you missed earlier are back. Two right answers on different days clears each one.</small>
      </span>
      <span className="mk-strip__go">
        Review <ArrowRight size={16} weight="bold" aria-hidden />
      </span>
    </Link>
  );
}
