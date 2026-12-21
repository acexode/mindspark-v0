import Link from "next/link";
import { ArrowRight, Brain } from "@phosphor-icons/react/dist/ssr";

/** The way in from Profile: what memory is for, how much it holds, and a link to see and change all of it. */
export function MemoryLinkCard({ count }: { count: number }) {
  return (
    <Link href="/profile/memory" className="card card--interactive mem-entry">
      <span className="mem-entry__icon" aria-hidden>
        <Brain size={24} weight="duotone" />
      </span>
      <span className="mem-entry__text">
        <strong>What Mindspark remembers</strong>
        <small>
          {count === 0
            ? "Nothing yet. Your goals and patterns from your study will show here, where you can change them."
            : `${count} ${count === 1 ? "note" : "notes"} about your learning that help the tutor pick up where you left off. See, change or remove any of them.`}
        </small>
      </span>
      <ArrowRight size={18} weight="bold" className="mem-entry__go" aria-hidden />
    </Link>
  );
}
