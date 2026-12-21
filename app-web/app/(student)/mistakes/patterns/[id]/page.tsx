import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { FixItPathway } from "@/features/mistakes/components/patterns/fix-it-pathway";
import { checkHref } from "@/features/mistakes/components/patterns/labels";
import { PatternHero } from "@/features/mistakes/components/patterns/pattern-hero";
import { dayLabel } from "@/lib/domain/misconceptions/explain";
import { buildPatternView } from "@/lib/server/misconceptions/view";
import { readProfileOrDefault } from "@/lib/server/profile/store";

export const metadata = { title: "A pattern — Mistakes notebook — Mindspark" };
export const dynamic = "force-dynamic";

/** One pattern: its check, its fix-it pathway, or the news that it was a false alarm or is put right. */
export default async function PatternPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const view = buildPatternView(await readProfileOrDefault(), decodeURIComponent(id));
  if (!view) notFound();
  const { state } = view;

  return (
    <section className="page mistakes pt-page">
      <Link className="pt-back" href="/mistakes/patterns">
        <ArrowLeft size={16} weight="bold" aria-hidden /> Patterns
      </Link>
      <PatternHero name={view.name} wording={view.wording} state={state} />

      {state.status === "suspected" && !view.checkable && (
        <div className="pt-callout">
          <div>
            <strong>We cannot check this one yet.</strong>
            <p>There are not enough other questions on it in the bank. It stays here, and the check opens as soon as there are.</p>
          </div>
        </div>
      )}

      {(state.status === "checking" || (state.status === "suspected" && view.checkable)) && (
        <div className="pt-callout">
          <div>
            <strong>{state.status === "checking" ? "Your check is half done." : "Three quick questions will tell us."}</strong>
            <p>If two or more go wrong in this same way, you get a short fix. If not, it was a false alarm. About 2 minutes.</p>
          </div>
          <Link className="btn btn--primary" href={checkHref(view.id) as Route}>
            {state.status === "checking" ? "Finish the check" : "Check now"} <ArrowRight size={18} weight="bold" aria-hidden />
          </Link>
        </div>
      )}

      {state.status === "dismissed" && (
        <div className="pt-callout is-good">
          <div>
            <strong>False alarm. You&apos;ve got this one.</strong>
            <p>Nothing to fix. If the same slip keeps coming up on new questions, we will check again, but not before.</p>
          </div>
          <Link className="btn btn--secondary" href="/practice">
            Keep practising
          </Link>
        </div>
      )}

      {state.status === "confirmed" && view.followUpDue && (
        <div className="pt-callout is-due">
          <div>
            <strong>Your follow-up is due today.</strong>
            <p>One question, to see whether the fix has stuck.</p>
          </div>
          <Link className="btn btn--primary" href={checkHref(view.id) as Route}>
            Answer one question <ArrowRight size={18} weight="bold" aria-hidden />
          </Link>
        </div>
      )}

      {state.status === "confirmed" && !view.followUpDue && state.guidedOn && state.nextCheckOn && (
        <p className="pt-next">Next follow-up: {dayLabel(state.nextCheckOn)}. You can go over the fix again any time.</p>
      )}

      {state.status === "resolved" && (
        <div className="pt-callout is-good">
          <div>
            <strong>Put right on {dayLabel(state.since)}.</strong>
            <p>You got it right on two different days, well after the check. The fix is still here if you ever want it.</p>
          </div>
        </div>
      )}

      <FixItPathway view={view} />
    </section>
  );
}
