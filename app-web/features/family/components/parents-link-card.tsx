import Link from "next/link";
import { ArrowRight, UsersThree } from "@phosphor-icons/react/dist/ssr";

/** The way in from Profile. */
export function ParentsLinkCard({ linked }: { linked: number }) {
  return (
    <Link href="/profile/parents" className="card card--interactive mem-entry">
      <span className="mem-entry__icon" aria-hidden>
        <UsersThree size={24} weight="duotone" />
      </span>
      <span className="mem-entry__text">
        <strong>Parents and guardians</strong>
        <small>{linked === 0 ? "Nobody is linked to you. Make a code to link a parent." : `${linked} ${linked === 1 ? "adult is" : "adults are"} linked to you. See who, and what they can see.`}</small>
      </span>
      <ArrowRight size={18} weight="bold" className="mem-entry__go" aria-hidden />
    </Link>
  );
}
