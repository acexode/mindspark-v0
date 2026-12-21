import type { GradeBand } from "@/lib/domain/ssce/types";

/**
 * WAEC/NECO grade targets. A subject's grade comes from its papers together; we model the objective paper as a
 * share `s` of the marks and the theory paper as the rest (content: `objectiveShare` in exam.json). To reach a band
 * starting at T%:
 *
 *   s × objective + (1 − s) × theory ≥ T   ⇒   theory ≥ (T − s × objective) / (1 − s)
 *
 * The objective figure is the student's current estimate (the WAEC/NECO page's), so the target moves as they practise.
 */

export type SsceTargetStatus = "on-track" | "reachable" | "stretch" | "lift-objective" | "no-evidence";

/** Above this share of theory marks a target is possible but a stretch: few candidates write that well. */
export const STRETCH_THEORY = 80;

export interface SsceTargetInput {
  subjectName: string;
  bands: readonly GradeBand[];
  targetGrade: string;
  objectiveShare: number;
  /** The objective estimate, or null until there is enough evidence. */
  objective: { percent: number; answered: number } | null;
  /** Answers still needed before an objective estimate is shown. */
  answersToEstimate: number;
  /** Average share of theory marks over the latest attempts, 0–100, or null with none. */
  theoryAverage: number | null;
  /** The latest school term score in the subject, for context. */
  termScore: number | null;
}

export interface SsceTarget {
  grade: string;
  /** The band's lowest percentage across the papers. */
  overall: number;
  status: SsceTargetStatus;
  /** Percentage of theory marks needed with the objective at its estimate. */
  theoryNeeded: number | null;
  /** With full theory marks, the least objective score that still reaches the band (lift-objective only). */
  objectiveFloor: number | null;
  sentence: string;
  reason: string;
}

export function ssceTarget(input: SsceTargetInput): SsceTarget {
  const band = input.bands.find((b) => b.grade === input.targetGrade) ?? input.bands[0];
  const T = band.min;
  const s = Math.min(0.9, Math.max(0.1, input.objectiveShare));
  const sharePct = Math.round(s * 100);
  const name = input.subjectName;
  const head = `To get ${band.grade} or better in ${name} you need about ${T}% across the papers`;
  const context = [
    input.theoryAverage !== null ? `Your theory answers average ${input.theoryAverage}% of the marks so far.` : null,
    input.termScore !== null ? `Your last school term score was ${input.termScore}%.` : null,
  ]
    .filter(Boolean)
    .join(" ");
  const shareNote = `We count the objective paper as about ${sharePct}% of the grade and theory as the rest.`;

  if (!input.objective) {
    const n = input.answersToEstimate;
    return {
      grade: band.grade,
      overall: T,
      status: "no-evidence",
      theoryNeeded: null,
      objectiveFloor: null,
      sentence: `${head}: for example ${T}% on the objective paper and ${T}% of the theory marks.`,
      reason: [`Answer ${n} more objective question${n === 1 ? "" : "s"} in ${name} and this becomes a target built on your own practice.`, context].filter(Boolean).join(" "),
    };
  }

  const o = input.objective.percent;
  const raw = (T - s * o) / (1 - s);
  const theoryNeeded = Math.max(0, Math.ceil(raw - 1e-9));
  const reasonBase = `${shareNote} Your objective estimate is ${o}% from ${input.objective.answered} answers.`;

  if (raw > 100) {
    const floor = Math.min(100, Math.ceil((T - (1 - s) * 100) / s - 1e-9));
    return {
      grade: band.grade,
      overall: T,
      status: "lift-objective",
      theoryNeeded: null,
      objectiveFloor: floor,
      sentence: `${head}. From ${o}% on the objective paper, even full theory marks would not get there: lift the objective paper to at least ${floor}% first, then aim for strong theory answers.`,
      reason: [reasonBase, context].filter(Boolean).join(" "),
    };
  }

  const onTrack = input.theoryAverage !== null && input.theoryAverage >= theoryNeeded;
  const sentence =
    theoryNeeded === 0
      ? `${head}. Your objective paper at ${o}% already carries you there; keep your theory answers steady.`
      : `${head}. Keeping the objective paper at about ${o}%, that means about ${theoryNeeded}% of the theory marks.`;
  return {
    grade: band.grade,
    overall: T,
    status: onTrack || theoryNeeded === 0 ? "on-track" : theoryNeeded > STRETCH_THEORY ? "stretch" : "reachable",
    theoryNeeded,
    objectiveFloor: null,
    sentence,
    reason: [reasonBase, context].filter(Boolean).join(" "),
  };
}
