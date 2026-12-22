import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { vivaKind } from "@/lib/domain/viva/kinds";
import { likelyQuestions, openingQuestion } from "@/lib/domain/viva/panel-notes";
import { persona } from "@/lib/domain/viva/personas";
import type { PlannedQuestion } from "@/lib/domain/viva/types";
import { vivaAccess } from "@/lib/server/viva/access";
import { getVivaSession } from "@/lib/server/viva/store";
import { PanelMark } from "@/features/viva/components/panel-mark";
import { PrintButton } from "@/features/viva/components/print-button";

export const metadata: Metadata = { title: "Likely questions — Mindspark" };

/**
 * Likely questions built by code from the source's headings, with no model: what the page offers when no model is
 * available, and a printable list to practise with at any time.
 */
export default async function LikelyQuestionsPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await vivaAccess();
  if (!access.ok) redirect("/onboarding");
  const session = await getVivaSession(access.profileId, (await params).id);
  const kind = session && vivaKind(session.kind);
  if (!session || !kind) notFound();

  const all: PlannedQuestion[] = [openingQuestion(kind, session.sections, session.source.topic), ...likelyQuestions(kind, session.sections)];
  const groups = new Map<string, PlannedQuestion[]>();
  for (const q of all) {
    const key = q.cite.from === "answer" ? "" : q.cite.sectionId;
    groups.set(key, [...(groups.get(key) ?? []), q]);
  }
  const title = (id: string) => session.sections.find((s) => s.id === id)?.title ?? "General";
  let n = 0;

  return (
    <section className="page viva-page viva-likely">
      <Link href={`/viva/${session.id}` as Route} className="viva-back viva-noprint">
        <ArrowLeft size={16} aria-hidden /> Back to the session
      </Link>
      <header className="viva-likely__head">
        <div>
          <span className="eyebrow">Likely questions · {kind.title}</span>
          <h1>{session.title}</h1>
          <p>
            Built by Mindspark from the headings of your {kind.source === "document" ? "document" : kind.source === "course" ? "module" : "notes"}, with no AI. Say each answer aloud, then
            tick it off. Panels ask in their own words, so practise the idea, not a script.
          </p>
        </div>
        <span className="viva-noprint">
          <PrintButton />
        </span>
      </header>
      <ol className="viva-likely__groups">
        {[...groups.entries()].map(([sectionId, questions]) => (
          <li key={sectionId || "general"} className="viva-likely__group">
            <h2>{title(sectionId)}</h2>
            <ol className="viva-likely__list">
              {questions.map((q) => {
                n += 1;
                const seat = kind.panel.indexOf(q.personaId);
                return (
                  <li key={`${n}-${q.question}`} className="viva-likely__item">
                    <span className="viva-likely__box" aria-hidden />
                    <span className="viva-likely__text">
                      <span>
                        <span className="viva-likely__n">{n}.</span> {q.question}
                      </span>
                      <span className="viva-likely__who">
                        <PanelMark id={q.personaId} seat={Math.max(0, seat)} size="sm" /> {persona(q.personaId).role}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
      </ol>
    </section>
  );
}
