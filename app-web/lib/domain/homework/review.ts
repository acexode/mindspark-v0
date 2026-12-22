import { checkWork, type CheckableProblem, type WorkCheck } from "@/lib/domain/maths-workspace/check";
import { parseLatex, unicodeToLatex } from "@/lib/domain/maths-workspace/engine";
import { freeSymbols } from "@/lib/domain/maths-workspace/evaluate";
import { isPlainValue, isSolvedForm } from "@/lib/domain/maths-workspace/final";
import { readLine } from "@/lib/domain/maths-workspace/line";
import { mathSegments } from "@/lib/domain/maths-workspace/problems";
import { plainExpression, readRewrite, rewriteGoal } from "@/lib/domain/maths-workspace/rewrite";
import { readSystem } from "@/lib/domain/maths-workspace/system";
import { lettersWanted, systemStart } from "@/lib/domain/maths-workspace/system-question";

/**
 * Reviewing an attempt. When the question is one equation in one unknown, a pair of linear equations, an
 * expression to simplify, expand or factorise, or a sum to work out, the maths workspace's
 * step checker reads the working exactly: every line must keep the same solutions (or value) as the line before, and
 * the first line that does not is named with its likely slip. No answer key is needed for that, so a homework
 * question can be checked too. Anything else goes to the tutor.
 */
const SOLVE_WORDS = /\b(solve|find|roots?|satisf|value of|determine)\b/i;
const EVALUATE_WORDS = /\b(evaluate|simplify|calculate|work out|find the value|what is)\b/i;
/** Maths typed as plain text: "Solve 5x - 7 = 3x + 9", "Find x if 3(x - 2) = 12". */
const PLAIN_EQUATION = /^(?:solve|find\s+[a-z]\s+(?:if|when|given that|in))(?:\s+the(?:\s+following)?\s+equation)?\s*:?\s*([^?]*?=[^?]*?)(?:\s*,?\s*for\s+[a-z])?\.?\s*$/i;

function asProblem(latex: string, statement: string): CheckableProblem | null {
  const line = readLine(latex);
  if (line.kind === "equations" && line.equations.length === 1) {
    const eq = line.equations[0]!;
    const symbols = new Set([...freeSymbols(eq.lhs), ...freeSymbols(eq.rhs)]);
    if (symbols.size !== 1) return null;
    const variable = [...symbols][0]!;
    if (isSolvedForm(latex, variable) || !SOLVE_WORDS.test(statement)) return null;
    return { kind: "solve", start: latex, variable };
  }
  if (line.kind === "expression" && EVALUATE_WORDS.test(statement) && !isPlainValue(latex)) {
    const json = parseLatex(latex);
    if (json !== null && freeSymbols(json).size === 0) return { kind: "evaluate", start: latex };
  }
  return null;
}

/** The problem the step checker can follow for this question, or null when it can't. */
export function checkableFor(question: string): CheckableProblem | null {
  const segments = mathSegments(question).filter((s) => !/^[a-z]$/i.test(s));
  const pair = SOLVE_WORDS.test(question) ? systemStart(question, segments) : null;
  if (pair) return { kind: "system", start: pair, find: lettersWanted(question, readSystem(pair)!.letters) };
  if (segments.length <= 1) {
    const goal = rewriteGoal(question);
    const expression = segments[0] ?? plainExpression(question);
    const rewrite = goal && expression ? readRewrite(expression, goal, null) : null;
    if (rewrite) return { kind: "rewrite", ...rewrite };
  }
  if (segments.length === 1) return asProblem(segments[0]!, question);
  if (segments.length > 1) return null;
  const plain = PLAIN_EQUATION.exec(question.replace(/\s+/g, " ").trim());
  if (!plain || (question.match(/=/g) ?? []).length !== 1) return null;
  return asProblem(unicodeToLatex(plain[1]!.trim().replace(/[−–]/g, "-")), question);
}

export interface MathsReview {
  check: WorkCheck;
  message: string;
}

export function reviewMaths(problem: CheckableProblem, lines: readonly string[]): MathsReview {
  const check = checkWork(problem, lines);
  const bad = check.firstProblem;
  const unchecked = check.lines.filter((l) => l.status === "unchecked").length;
  const message =
    bad !== null
      ? check.lines[bad]?.status === "unreadable"
        ? `Line ${bad + 1} couldn't be read. Check it for a missing number or bracket.`
        : bad === 0
          ? "Your first line doesn't follow from the question. Have another look at it."
          : `Your working is right up to line ${bad}. Line ${bad + 1} is where it goes wrong.`
      : check.solved
        ? "Every line follows from the one before, and your last line fits the question. Your working checks out."
        : unchecked > 0
          ? "Nothing wrong found, but some lines could not be checked exactly. Keep going, one step per line."
          : problem.kind === "rewrite"
            ? "Every line is equal to the question. If your last line is as far as it goes, you have it; if not, keep going."
            : "Every line follows from the one before. Keep going until your last line is the answer.";
  return { check, message };
}
