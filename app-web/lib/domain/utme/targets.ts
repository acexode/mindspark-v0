import type { Phase, SubjectPrediction, SubjectTarget } from "./types";

/**
 * The agreed split for 220: bank marks in the two subjects that come easiest, and lift the two
 * hardest from guessing level with their common, simpler topics. Sums to 224.
 */
export const BASE_TARGETS = [72, 68, 42, 42] as const;
const CEILING = 90;
/** A subject already near its base target gets a stretch above where it stands. */
const STRETCH = 8;

/**
 * Sorts subjects into an easy pair and a hard pair by predicted score and sets a target for each.
 * Ties keep the student's own subject order, so the result is stable.
 */
export function setTargets(predictions: SubjectPrediction[], nameOf: (id: string) => string = (id) => id): SubjectTarget[] {
  const ranked = predictions
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p.mid - a.p.mid || a.i - b.i)
    .map(({ p }) => p);

  return ranked.map((p, rank) => {
    const base = BASE_TARGETS[Math.min(rank, BASE_TARGETS.length - 1)];
    const target = Math.min(CEILING, Math.max(base, p.mid + STRETCH));
    const band = rank < 2 ? "easy" : "hard";
    const name = nameOf(p.subjectId);
    const reason =
      band === "easy"
        ? `${name} is one of your two strongest subjects (about ${p.mid} now). Most of your extra marks should come from here first.`
        : `${name} is one of your two hardest subjects (about ${p.mid} now). Its most common, simpler topics are enough to reach ${target}.`;
    return { subjectId: p.subjectId, band, target, reason };
  });
}

/**
 * Phase 1: easy pair up to about 70. Phase 2: hard pair up to about 40. Phase 3: most marks per hour anywhere.
 * Uses the middle of each predicted range.
 */
export function currentPhase(predictions: SubjectPrediction[], targets: SubjectTarget[]): Phase {
  const mid = (id: string) => predictions.find((p) => p.subjectId === id)?.mid ?? 0;
  const easy = targets.filter((t) => t.band === "easy");
  const hard = targets.filter((t) => t.band === "hard");
  if (easy.some((t) => mid(t.subjectId) < Math.min(70, t.target - 2))) return 1;
  if (hard.some((t) => mid(t.subjectId) < 40)) return 2;
  return 3;
}

export const PHASE_COPY: Record<Phase, { title: string; summary: string }> = {
  1: { title: "Bank your strong subjects", summary: "Most of today goes to your two easier subjects until both reach about 70." },
  2: { title: "Lift your harder subjects", summary: "Your strong subjects are in place. Now the common, simpler topics in your two harder subjects." },
  3: { title: "Chase the remaining marks", summary: "Every subject is near target. Today goes wherever an hour earns the most marks." },
};
