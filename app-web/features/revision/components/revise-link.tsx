import Link from "next/link";
import { Cards } from "@phosphor-icons/react/dist/ssr";
import type { LinkLike } from "@/components/ui/link-like";

/** The quiet "Revise" entry on topic and lesson pages. */
export function ReviseLink({ href, label = "Revision card", link: A = Link }: { href: string; label?: string; link?: LinkLike }) {
  return (
    <A className="revise-link" href={href}>
      <Cards size={16} weight="duotone" aria-hidden />
      <span>{label}</span>
    </A>
  );
}
