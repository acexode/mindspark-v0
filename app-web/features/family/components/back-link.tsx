import Link from "next/link";
import type { Route } from "next";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href as Route} className="fam-back no-print">
      <CaretLeft size={14} weight="bold" aria-hidden /> {children}
    </Link>
  );
}
