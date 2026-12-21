import { notFound, redirect } from "next/navigation";
import { answerPatternFollowUp, answerPatternProbe } from "@/features/mistakes/server/pattern-actions";
import { patternHref } from "@/features/mistakes/components/patterns/labels";
import { QuickQuestions } from "@/features/mistakes/components/patterns/quick-questions";
import { StartCheck } from "@/features/mistakes/components/patterns/start-check";
import { buildCheckView } from "@/lib/server/misconceptions/view";
import { readProfileOrDefault } from "@/lib/server/profile/store";

export const metadata = { title: "Quick check — Mindspark" };
export const dynamic = "force-dynamic";

/** The three-question check, or a one-question follow-up. Answer keys stay on the server (toPublicQuestion). */
export default async function PatternCheckPage({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const view = buildCheckView(await readProfileOrDefault(), id);
  if (!view) {
    // Nothing to ask today (already checked, or the follow-up is not due): the pattern's page says where it stands.
    if (/^(sec|ug)\.[a-z0-9-]+\.mc\.[a-z0-9-]+$/.test(id)) redirect(patternHref(id));
    notFound();
  }

  return (
    <section className="page pt-check-page">
      {view.mode === "start" ? (
        <StartCheck id={id} name={view.pattern.name} wording={view.pattern.wording} />
      ) : (
        <QuickQuestions
          key={view.mode}
          id={id}
          name={view.pattern.name}
          mode={view.mode}
          questions={view.questions}
          answeredBefore={view.answered}
          total={view.total}
          submit={(view.mode === "check" ? answerPatternProbe : answerPatternFollowUp).bind(null, id)}
        />
      )}
    </section>
  );
}
