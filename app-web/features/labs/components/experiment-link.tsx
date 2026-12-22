import Link from "next/link";
import type { Route } from "next";
import { Flask } from "@phosphor-icons/react/dist/ssr";

/** "Try this experiment": under a graded answer whose question is about a virtual practical. */
export function ExperimentLink({ experiment }: { experiment?: { title: string; href: string } }) {
  if (!experiment) return null;
  return (
    <Link className="feedback-lab" href={experiment.href as Route}>
      <Flask size={18} weight="duotone" aria-hidden />
      <span>
        Try this experiment: <strong>{experiment.title}</strong>
      </span>
    </Link>
  );
}
