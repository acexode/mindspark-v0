import Link from "next/link";
import { ArrowRight, Backpack } from "@phosphor-icons/react/dist/ssr";

/** A quiet way in from Home and the tutor: bring a homework or assignment question and get help without being handed the answer. */
export function HomeworkPrompt({ level }: { level: "secondary" | "undergraduate" }) {
  const noun = level === "secondary" ? "homework" : "an assignment";
  return (
    <Link href="/homework" className="hw-prompt">
      <span className="hw-prompt__icon" aria-hidden>
        <Backpack size={22} weight="duotone" />
      </span>
      <span className="hw-prompt__text">
        <strong>Stuck on {noun}?</strong>
        <span>Type it, upload it or take a photo. You get hints and steps, not the answer.</span>
      </span>
      <ArrowRight size={18} aria-hidden className="hw-prompt__go" />
    </Link>
  );
}
