import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, Certificate } from "@phosphor-icons/react/dist/ssr";
import { igcseSubjects } from "@/lib/content/igcse";

/** The way from Home to the IGCSE papers. It names only the subjects that have them. */
export function IgcsePrompt() {
  const names = igcseSubjects().map((s) => `${s.displayName} (${s.tier})`);
  if (names.length === 0) return null;
  return (
    <Link href={"/igcse" as Route} className="hw-prompt">
      <span className="hw-prompt__icon" aria-hidden>
        <Certificate size={22} weight="duotone" />
      </span>
      <span className="hw-prompt__text">
        <strong>Practise for your IGCSE papers</strong>
        <span>{new Intl.ListFormat("en").format(names)}: questions in the style of the real papers.</span>
      </span>
      <ArrowRight size={18} aria-hidden className="hw-prompt__go" />
    </Link>
  );
}
