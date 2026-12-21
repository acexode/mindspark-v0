import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { ContentBlockView } from "@/features/lesson/components/content-block";
import { AskTutorPanel } from "@/features/tutor/components/ask-tutor-panel";
import { MathText } from "@/components/ui/math-text";
import type { PatternView } from "@/lib/server/misconceptions/view";
import { FixItQuestions } from "./fix-it-questions";

/** Opening questions for the tutor here: all about this mistake, sent in explain mode. */
const TUTOR_STARTERS = [
  "Why does the way I have been doing it give the wrong answer?",
  "Show me the right way with a small example.",
  "How can I check my answer so I catch this next time?",
];

/**
 * The fix-it pathway for a confirmed pattern: the lesson blocks that speak to it, a worked example walked step by
 * step, the tutor (who knows which mistake this is), then three targeted questions.
 */
export function FixItPathway({ view }: { view: PatternView }) {
  const fix = view.fix;
  if (!fix) return null;
  const resolved = view.state.status === "resolved";
  let n = 0;
  const step = () => (n += 1);

  return (
    <ol className="pt-path" aria-label="The fix, step by step">
      {fix.lessons.some((l) => l.blocks.length > 0) && (
        <li className="pt-path__step">
          <StepHead n={step()} title="The right way, from the lesson" />
          {fix.lessons.map((lesson) => (
            <div key={lesson.href} className="pt-lesson">
              {lesson.blocks.map((block, i) => (
                <ContentBlockView key={i} block={block} />
              ))}
              <Link className="mc-note__link" href={lesson.href as Route}>
                <span>Read the whole lesson: {lesson.title}</span>
                <ArrowRight size={14} weight="bold" aria-hidden />
              </Link>
            </div>
          ))}
        </li>
      )}

      {fix.example && (
        <li className="pt-path__step">
          <StepHead n={step()} title="See it done, one step at a time" />
          <Link className="pt-example" href={fix.example.href as Route}>
            <span className="pt-example__kicker">Worked example · you predict some of the steps</span>
            <span className="pt-example__title">{fix.example.title}</span>
            <span className="pt-example__problem">
              <MathText text={fix.example.problem} />
            </span>
            <span className="pt-example__go">
              Walk through it <ArrowRight size={16} weight="bold" aria-hidden />
            </span>
          </Link>
        </li>
      )}

      <li className="pt-path__step">
        <StepHead n={step()} title="Ask the tutor about it" />
        <p className="pt-path__note">The tutor knows which mistake this is, so you can ask about it directly.</p>
        <div className="pt-tutor">
          <AskTutorPanel
            scope={{ subtopicId: fix.subtopicId, surface: "lesson", misconceptionId: view.id }} suggestions={TUTOR_STARTERS}
            emptyText="Ask about this mistake: why it happens, or how to catch it next time."
          />
        </div>
      </li>

      {!resolved && fix.questions.length > 0 && (
        <li className="pt-path__step">
          <StepHead n={step()} title="Three questions to lock it in" />
          <FixItQuestions id={view.id} questions={fix.questions} done={Boolean(view.state.guidedOn)} />
        </li>
      )}
    </ol>
  );
}

function StepHead({ n, title }: { n: number; title: string }) {
  return (
    <h2 className="pt-path__head">
      <span className="pt-path__n num" aria-hidden>
        {n}
      </span>
      {title}
    </h2>
  );
}
