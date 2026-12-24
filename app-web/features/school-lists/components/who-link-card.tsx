import Link from "next/link";
import { ArrowRight, Eye } from "@phosphor-icons/react/dist/ssr";

export function WhoLinkCard() {
  return (
    <Link href="/profile/who-can-see" className="card card--interactive mem-entry">
      <span className="mem-entry__icon" aria-hidden>
        <Eye size={24} weight="duotone" />
      </span>
      <span className="mem-entry__text">
        <strong>Who can see my work</strong>
        <small>Every teacher and parent who can see something of yours, and exactly what they see.</small>
      </span>
      <ArrowRight size={18} weight="bold" className="mem-entry__go" aria-hidden />
    </Link>
  );
}
