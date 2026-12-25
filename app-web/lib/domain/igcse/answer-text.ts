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

function numberLatex(value: string, accuracy: PaperAccuracy, form?: string, measured = false): string {
  const maths = readMaths(value);
  if (!maths) return value;
  if (accuracy === "exact") {
    // An amount of money or a measurement that comes out exactly is written as a decimal, not as 99/4.
    const decimal = Number(maths.at({}).toFixed(4));
    return measured && !form && maths.latex.includes("frac") && Math.abs(decimal - maths.at({})) < 1e-12 ? String(decimal) : maths.latex;
  }
  const n = maths.at({});
  if (form !== "standard-form") return rounded(n, accuracy);
  const power = Math.floor(Math.log10(Math.abs(n)));
  return `${rounded(n / 10 ** power, accuracy)} \\times 10^{${power}}`;
}

const currency = (before?: string): string => (before && !before.includes("=") ? before : "");
/** "cm" stands off its number; "°" and "%" do not. */
export const unitText = (after?: string): string => (!after ? "" : /^[°%]/.test(after) && after !== "°C" ? after : ` ${after}`);

/** The right answer ready to show, with its unit or currency, as text with `$maths$` in it. */
export function answerLine(answer: PaperAnswer): string {
  const shown = answerText(answer);
  if ("text" in shown) return shown.text;
  return `${"before" in answer ? currency(answer.before) : ""}$${shown.latex}$${"after" in answer ? unitText(answer.after) : ""}`;
}

export function answerText(answer: PaperAnswer): AnswerText {
  switch (answer.kind) {
    case "number":
      return { latex: numberLatex(answer.value, answer.accuracy, answer.form, Boolean(answer.after || currency(answer.before))) };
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
