export type PipState = "right" | "wrong" | "blank" | "now" | "waiting" | "answered";

const WORDS: Record<PipState, string> = {
  right: "right",
  wrong: "wrong",
  blank: "no answer",
  now: "now",
  waiting: "to come",
  answered: "answered",
};

/** One mark per question: a row the eye can read at a glance, and a sentence for a screen reader. */
export function Pips({ states, label }: { states: PipState[]; label: string }) {
  const right = states.filter((s) => s === "right").length;
  const played = states.filter((s) => s === "right" || s === "wrong" || s === "blank").length;
  return (
    <ol className="arena-pips" aria-label={`${label}: ${right} right of ${played} played`}>
      {states.map((s, i) => (
        <li key={i} className="arena-pip" data-state={s}>
          <span className="sr-only">
            Question {i + 1}, {WORDS[s]}
          </span>
        </li>
      ))}
    </ol>
  );
}
