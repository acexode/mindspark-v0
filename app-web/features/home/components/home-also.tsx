import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";

export interface HomeAlso {
  text: string;
  label: string;
  href: string;
}

/** Under Home's one "fix this" card: the other thing waiting, in a line, with the page it lives on. */
export function HomeAlsoLine({ also }: { also: HomeAlso }) {
  return (
    <p className="home-also">
      <span>{also.text}</span>{" "}
      <Link href={also.href as Route}>
        {also.label} <ArrowRight size={14} weight="bold" aria-hidden />
      </Link>
    </p>
  );
}
