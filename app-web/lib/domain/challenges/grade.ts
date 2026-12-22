import type { ChallengeStage, ChoiceStage, OrderStage, ShortStage } from "@/lib/content/challenge-schema";
import { quickCheck } from "@/lib/domain/teach-back/quick-check";
import { wordCount } from "@/lib/domain/teach-back/text";
import { checkNumeric, type NumericNote } from "./numeric";
import { isUnitId, type UnitId } from "./units";

/**
 * Marking one stage. Pure and deterministic for every kind: a number with its unit, a multiple-choice pick, an
 * order, a short answer against guide points (the Teach Me Back phrase check), and a choice with its reasons,
 * scored by the rubric. A numeric stage allows a second try for half marks; every other kind is one go.
 */
export type StageAnswer =
  | { kind: "numeric"; value: number; unit: UnitId }
  | { kind: "mcq"; optionId: string }
  | { kind: "order"; order: string[] }
  | { kind: "short"; text: string }
  | { kind: "choice"; optionId: string; reasonIds: string[] };

export interface StageOutcome {
  /** Full marks. */
  ok: boolean;
  earned: number;
  outOf: number;
  /** No more tries: the answer, the solution and the feedback can be shown. */
  settled: boolean;
  tries: number;
  message: string;
  note?: NumericNote | null;
}

export const MIN_SHORT_WORDS = 6;
export const MAX_SHORT_CHARS = 1500;

export function maxTries(stage: Pick<ChallengeStage, "kind">): number {
  return stage.kind === "numeric" ? 2 : 1;
}

export function stageMarks(stage: ChallengeStage): number {
  switch (stage.kind) {
    case "short":
      return stage.marks ?? stage.points.length;
    case "choice":
      return Math.max(...stage.options.map((o) => o.score)) + stage.pickReasons;
    default:
      return stage.marks;
  }
}

/** Why an answer cannot be marked yet (wrong shape, too short, wrong count of reasons), or null. Costs no try. */
export function answerProblem(stage: ChallengeStage, answer: StageAnswer): string | null {
  if (answer.kind !== stage.kind) return "That answer does not fit this stage.";
  switch (answer.kind) {
    case "numeric":
      if (!Number.isFinite(answer.value)) return "Enter a number.";
      if (!isUnitId(answer.unit)) return "Choose a unit.";
      return null;
    case "mcq":
      return stage.kind === "mcq" && stage.options.some((o) => o.id === answer.optionId) ? null : "Pick one of the options.";
    case "order": {
      if (stage.kind !== "order") return null;
      const ids = stage.items.map((i) => i.id);
      const given = answer.order;
      const same = given.length === ids.length && new Set(given).size === ids.length && given.every((id) => ids.includes(id));
      return same ? null : "Place every step once.";
    }
    case "short":
      if (answer.text.length > MAX_SHORT_CHARS) return `Keep it under ${MAX_SHORT_CHARS} characters.`;
      return wordCount(answer.text) < MIN_SHORT_WORDS ? "Write a sentence or two first." : null;
    case "choice": {
      if (stage.kind !== "choice") return null;
      if (!stage.options.some((o) => o.id === answer.optionId)) return "Choose one of the options.";
      const picked = new Set(answer.reasonIds);
      if (picked.size !== stage.pickReasons || answer.reasonIds.some((r) => !stage.reasons.some((x) => x.id === r))) {
        return `Pick ${stage.pickReasons === 1 ? "one reason" : `${stage.pickReasons} reasons`} for your choice.`;
      }
      return null;
    }
  }
}

/** Marks an answer. The caller has checked `answerProblem` and that a try is left; `triesBefore` counts earlier tries. */
export function markStage(stage: ChallengeStage, answer: StageAnswer, triesBefore: number): StageOutcome {
  const outOf = stageMarks(stage);
  const tries = triesBefore + 1;
  const last = tries >= maxTries(stage);
  if (stage.kind === "numeric" && answer.kind === "numeric") {
    const check = checkNumeric(stage, answer.value, answer.unit);
    const earned = check.ok ? (tries === 1 ? outOf : outOf / 2) : 0;
    const message = check.ok ? check.message : last ? `${check.message} That was your last try.` : `${check.message} You have one more try, for half marks.`;
    return { ok: check.ok, earned, outOf, settled: check.ok || last, tries, message, note: check.note };
  }
  if (stage.kind === "mcq" && answer.kind === "mcq") {
    const ok = answer.optionId === stage.correctOptionId;
    return { ok, earned: ok ? outOf : 0, outOf, settled: true, tries, message: ok ? "Right." : "Not this one." };
  }
  if (stage.kind === "order" && answer.kind === "order") return markOrder(stage, answer.order, tries);
  if (stage.kind === "short" && answer.kind === "short") return markShort(stage, answer.text, tries);
  if (stage.kind === "choice" && answer.kind === "choice") return markChoice(stage, answer.optionId, answer.reasonIds, tries);
  return { ok: false, earned: 0, outOf, settled: false, tries: triesBefore, message: "That answer does not fit this stage." };
}

/** Pairs of neighbours in the right order, as a share of the marks, to the nearest half mark. */
export function markOrder(stage: OrderStage, order: readonly string[], tries: number): StageOutcome {
  const rank = new Map(stage.items.map((item, i) => [item.id, i]));
  let pairs = 0;
  for (let i = 0; i + 1 < order.length; i += 1) {
    if ((rank.get(order[i]) ?? -1) + 1 === rank.get(order[i + 1])) pairs += 1;
  }
  const ok = pairs === stage.items.length - 1;
  const earned = Math.round(((2 * stage.marks * pairs) / (stage.items.length - 1))) / 2;
  const message = ok ? "Right: every step in its place." : pairs === 0 ? "None of the steps follow on as they should." : `${pairs} of ${stage.items.length - 1} steps follow on correctly.`;
  return { ok, earned, outOf: stage.marks, settled: true, tries, message };
}

/** Which guide points the answer covers, by the offline phrase check. */
export function shortCovered(stage: ShortStage, text: string): Array<{ id: string; covered: boolean; evidence?: string }> {
  const marking = quickCheck({ points: stage.points.map((p) => ({ id: p.id, text: p.text, accept: p.accept })), errors: [] }, text);
  return marking.points.map((p) => ({ id: p.id, covered: p.status === "covered", ...(p.evidence ? { evidence: p.evidence } : {}) }));
}

export function markShort(stage: ShortStage, text: string, tries: number): StageOutcome {
  const outOf = stageMarks(stage);
  const covered = shortCovered(stage, text).filter((p) => p.covered).length;
  const earned = Math.min(covered, outOf);
  const message = earned === outOf ? "Your answer covers what the guide looks for." : earned === 0 ? "The quick check found none of the guide points." : `The quick check found ${earned} of ${outOf}.`;
  return { ok: earned === outOf, earned, outOf, settled: true, tries, message };
}

export function markChoice(stage: ChoiceStage, optionId: string, reasonIds: readonly string[], tries: number): StageOutcome {
  const outOf = stageMarks(stage);
  const option = stage.options.find((o) => o.id === optionId);
  const backing = stage.reasons.filter((r) => reasonIds.includes(r.id) && r.supports.includes(optionId)).length;
  const earned = (option?.score ?? 0) + Math.min(backing, stage.pickReasons);
  const ok = earned === outOf;
  const message = ok ? "A sound decision, well backed." : backing < stage.pickReasons ? "Look again at which reasons actually back your choice." : "Your reasons fit your choice; the choice itself has a weakness.";
  return { ok, earned, outOf, settled: true, tries, message };
}
