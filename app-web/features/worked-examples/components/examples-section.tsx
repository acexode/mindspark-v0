import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, CheckCircle, Footprints, Lightbulb } from "@phosphor-icons/react/dist/ssr";
import { MathText } from "@/components/ui/math-text";
import type { WorkedExample } from "@/lib/content/examples-schema";

export interface ExampleCard {
  id: string;
  title: string;
  difficulty: WorkedExample["difficulty"];
  problem: string;
  steps: number;
  predicts: number;
  href: string;
  /** Walked through to the end before. */
  walked: boolean;
}

/** Server-side summary of an example for a card: no step, option or answer leaves the server here. */
export function exampleCard(example: WorkedExample, href: string, walked = false): ExampleCard {
  return {
    id: example.id,
    title: example.title,
    difficulty: example.difficulty,
    problem: example.problem,
    steps: example.steps.length,
    predicts: example.steps.filter((s) => s.predict).length,
    href,
    walked,
  };
}

export const DIFFICULTY_LABEL: Record<WorkedExample["difficulty"], string> = { core: "Core", stretch: "Stretch" };

/** The "Worked examples" section at the end of a lesson: one card per example, each opening its walkthrough. */
export function ExamplesSection({ subtopicName, cards }: { subtopicName: string; cards: ExampleCard[] }) {
  if (cards.length === 0) return null;
  return (
    <section className="we-section" id="worked-examples" aria-labelledby="we-section-title">
      <header className="we-section__head">
        <p className="we-section__eyebrow">
          <Footprints size={16} weight="duotone" aria-hidden /> Worked examples
        </p>
        <h2 id="we-section-title">See {subtopicName.toLowerCase()} solved, one step at a time</h2>
        <p className="we-section__lead">
          Each step comes with the reason for it. At the key steps you pick what comes next before it is shown.
        </p>
      </header>
      <ol className="we-cards">
        {cards.map((card, i) => (
          <li key={card.id}>
            <Link className={`we-card${card.walked ? " is-walked" : ""}`} href={card.href as Route}>
              <span className="we-card__top">
                <span className="we-card__num">Example {i + 1}</span>
                <span className="we-card__chips">
                  {card.walked && (
                    <span className="we-chip is-walked">
                      <CheckCircle size={14} weight="fill" aria-hidden /> Walked through
                    </span>
                  )}
                  <span className={`we-chip is-${card.difficulty}`}>{DIFFICULTY_LABEL[card.difficulty]}</span>
                </span>
              </span>
              <span className="we-card__title">
                <MathText text={card.title} />
              </span>
              <span className="we-card__problem">
                <MathText text={card.problem} />
              </span>
              <span className="we-card__foot">
                <span className="we-card__meta">
                  {card.steps} steps
                  <span aria-hidden> · </span>
                  <Lightbulb size={14} weight="duotone" aria-hidden /> {card.predicts === 1 ? "1 to predict" : `${card.predicts} to predict`}
                </span>
                <span className="we-card__go">
                  {card.walked ? "Walk through again" : "Walk through it"} <ArrowRight size={16} weight="bold" aria-hidden />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
