import Link from "next/link";
import { ArrowRight, Target } from "@phosphor-icons/react/dist/ssr";
import type { UtmeLink } from "@/lib/server/academics/results";

/** UTME targets already live on the UTME page (the 220+ promise and the prediction), so this only points there. */
export function UtmeLinkCard({ link }: { link: UtmeLink }) {
  const text =
    link.kind === "range"
      ? `Your UTME estimate is ${link.low}–${link.high} out of 400. The UTME page shows what lifts it toward 220 and beyond.`
      : link.kind === "early"
        ? `Your UTME estimate needs about 20 answers; you have ${link.answers}. The UTME page builds your daily set toward 220.`
        : "Set up UTME prep to get a predicted score and a daily plan toward 220.";
  return (
    <Link href="/utme" className="acad-utme card card--interactive">
      <span className="acad-utme__icon" aria-hidden>
        <Target size={22} />
      </span>
      <span className="acad-utme__body">
        <strong>JAMB UTME</strong>
        <span>{text}</span>
      </span>
      <ArrowRight size={18} aria-hidden />
    </Link>
  );
}
