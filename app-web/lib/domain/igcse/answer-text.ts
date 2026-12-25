import type { PaperAccuracy, PaperAnswer } from "@/lib/content/paper-question-schema";
import { parseInequality } from "./inequality";
import { roundTo, unitOf } from "./number";
import { readMaths } from "./value";

/** The right answer as a student should have written it, for the page after marking: LaTeX, or plain words. */
export type AnswerText = { latex: string } | { text: string };

function rounded(value: number, accuracy: Exclude<PaperAccuracy, "exact">): string {
  const unit = unitOf(value, accuracy);
  const n = roundTo(value, unit);
  return n.toFixed(Math.max(0, -Math.round(Math.log10(unit))));
}

function numberLatex(value: string, accuracy: PaperAccuracy, form?: string): string {
  const maths = readMaths(value);
  if (!maths) return value;
  if (accuracy === "exact") return maths.latex;
  const n = maths.at({});
  if (form !== "standard-form") return rounded(n, accuracy);
  const power = Math.floor(Math.log10(Math.abs(n)));
  return `${rounded(n / 10 ** power, accuracy)} \\times 10^{${power}}`;
}

export function answerText(answer: PaperAnswer): AnswerText {
  switch (answer.kind) {
    case "number":
      return { latex: numberLatex(answer.value, answer.accuracy, answer.form) };
    case "numbers":
      return { latex: answer.values.map((value, i) => `${answer.labels ? `${/^[a-z]$/i.test(answer.labels[i]!) ? answer.labels[i] : `\\text{${answer.labels[i]}}`} = ` : ""}${numberLatex(value, answer.accuracy)}`).join(",\\; ") };
    case "expression":
      return { latex: readMaths(answer.value)?.latex ?? answer.value };
    case "inequality":
      return { latex: parseInequality(answer.value)?.latex ?? answer.value };
    case "choice":
      return { text: answer.options[answer.correct]! };
    case "written":
      return { text: answer.model };
  }
}
