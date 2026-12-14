import Link from "next/link";
import type { Route } from "next";
import { Cards } from "@phosphor-icons/react/dist/ssr";

/** The quiet "Revise" entry on topic and lesson pages. */
export function ReviseLink({ href, label = "Revision card" }: { href: string; label?: string }) {
  return (
    <Link className="revise-link" href={href as Route}>
      <Cards size={16} weight="duotone" aria-hidden />
      <span>{label}</span>
    </Link>
  );
}
