import { useId } from "react";
import { MathText } from "@/components/ui/math-text";
import type { TeachBackView } from "@/lib/domain/teach-back/view";

const MODE_NOTE = {
  quick: "Quick check: your words were matched offline against the lesson's key points. It is generous, and it cannot judge how clearly you explained.",
  ai: "AI feedback: a model read your explanation against the lesson's key points, and every quote below was checked against what you wrote. It can still be wrong.",
} as const;

/** The three-part feedback, each part tied to a key point: what was explained well, what is missing, what is wrong. */
export function Feedback({ view, opening, since }: { view: TeachBackView; opening: string; since?: TeachBackView | null }) {
  // After the follow-up, only what changed is shown under "explained well": the rest is already above.
  const improved = (id: string, status: string) => !since || since.points.find((p) => p.id === id)?.status !== status;
  const well = view.points.filter((p) => p.status !== "missing" && improved(p.id, p.status));
  const id = useId();
  const missing = view.points.filter((p) => p.status !== "covered");
  const textOf = (id?: string) => view.points.find((p) => p.id === id)?.text;

  return (
    <div className="tb-feedback">
      <p className="tb-feedback__opening">{opening}</p>

      {well.length > 0 && (
        <section className="tb-part is-well" aria-labelledby={`${id}-well`}>
          <h3 id={`${id}-well`}>{since ? "Now explained" : "What you explained well"}</h3>
          <ul>
            {well.map((point) => (
              <li key={point.id}>
                <span className="tb-part__point">
                  <MathText text={point.text} />
                  {point.status === "partly" && <span className="tb-tag">partly</span>}
                </span>
                {point.evidence && (
                  <q className="tb-quote">
                    <MathText text={point.evidence} />
                  </q>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {missing.length > 0 && (
        <section className="tb-part is-missing" aria-labelledby={`${id}-missing`}>
          <h3 id={`${id}-missing`}>{since ? "Still to add" : well.length > 0 ? "What to add" : "What a full explanation covers"}</h3>
          <ul>
            {missing.map((point) => (
              <li key={point.id}>
                <span className="tb-part__point">
                  <MathText text={point.text} />
                  {point.status === "partly" && <span className="tb-tag">say more</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {view.incorrect.length > 0 && (
        <section className="tb-part is-wrong" aria-labelledby={`${id}-wrong`}>
          <h3 id={`${id}-wrong`}>Worth correcting</h3>
          <ul>
            {view.incorrect.map((wrong, i) => (
              <li key={i}>
                <q className="tb-quote">
                  <MathText text={wrong.text} />
                </q>
                <span className="tb-correction">
                  <MathText text={wrong.correction} />
                </span>
                {textOf(wrong.keyPoint) && (
                  <span className="tb-part__about">
                    About: <MathText text={textOf(wrong.keyPoint)!} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="tb-mode-note">
        <span className={`tb-mode is-${view.mode}`}>{view.mode === "ai" ? "AI feedback" : "Quick check"}</span>
        <span>{MODE_NOTE[view.mode]}</span>
      </p>
    </div>
  );
}

/** A plain, warm opening line that says where the explanation stands without grading it. */
export function openingFor(view: TeachBackView, followUpDone: boolean): string {
  const covered = view.points.filter((p) => p.status === "covered").length;
  const total = view.points.length;
  if (view.coverage >= 80 && view.incorrect.length === 0) return `That would teach it well. You explained ${covered} of the ${total} key points clearly.`;
  if (followUpDone) return `With your extra answer, your explanation now covers ${covered} of the ${total} key points.`;
  if (covered === 0 && view.points.every((p) => p.status === "missing")) return "This is a start. A full explanation needs a few more of the lesson's ideas; here is what to bring in.";
  return `Good start. You explained ${covered} of the ${total} key points clearly${view.incorrect.length > 0 ? ", and one or two things need correcting" : ""}.`;
}
