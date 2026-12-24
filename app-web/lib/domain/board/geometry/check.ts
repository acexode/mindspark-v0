import { evaluate } from "./evaluate";
import { measure, RELATIONS, type Relation } from "./relations";
import { makeTrials, moveOf, type Move, type Trial } from "./trials";
import { isCircleKind, isLineKind, isPointKind, type GeoObject, type ObjectId, type Shapes } from "./types";

/** One thing the finished drawing must contain, and what must be true of it. */
export interface Target {
  /** The name later facts use for whatever is found. */
  as: string;
  find: "line" | "point" | "circle";
  /** In the student's words: "a line that cuts AB in half at right angles". */
  what: string;
  /** Each fact, with what to say when it is the one missing. */
  must: Array<Relation & { missing: string }>;
}

/** holds: true now and however the points move. by-eye: about right now, but not built in. no: not true. */
export type FactState = "holds" | "by-eye" | "no";

export interface TargetReport {
  what: string;
  state: "found" | "by-eye" | "missing" | "waiting";
  /** What to say about it, when it is not found. */
  say?: string;
  /** The student's object it was matched with. */
  id?: ObjectId;
}

export interface CheckResult {
  status: "done" | "by-eye" | "not-yet" | "empty";
  targets: TargetReport[];
  /** Moves for the screen to act out: a few that the finished drawing survived, or the one that broke it. */
  moves: Move[];
  /** How many different places the points were moved to. */
  tried: number;
}

/** Off by less than this is exact: only rounding is left. */
const EXACT = 1e-5;
/** Off by less than this looks right to the eye. */
const NEARLY = { cm: 0.25, deg: 4 } as const;
/** A fact needs to survive at least this many moves in which everything still exists. */
const ENOUGH = 5;

const KIND = { line: isLineKind, point: isPointKind, circle: isCircleKind } as const;

interface Judged {
  state: FactState;
  /** The trial that pulled it furthest from true. */
  broke?: Trial;
}

type Binding = Record<string, ObjectId>;
interface Match {
  score: number;
  reports: TargetReport[];
  broke?: Trial;
}

/**
 * Checks a drawing against a task. The student never says which line is "the answer": every line, point or circle
 * of theirs is tried in each role, and the best match is what the report talks about. Each fact is measured on the
 * drawing as it stands and again after the free points have been moved, so only what was constructed passes.
 */
export function checkConstruction(objects: readonly GeoObject[], targets: readonly Target[]): CheckResult {
  const mine = objects.filter((o) => !o.given);
  if (mine.length === 0) return { status: "empty", targets: targets.map((t) => ({ what: t.what, state: "missing" })), moves: [], tried: 0 };

  const now = evaluate(objects);
  const trials = makeTrials(objects);
  const best: { found: Match } = { found: { score: -1, reports: [] } };

  const search = (index: number, bound: Binding, reports: TargetReport[], score: number, broke?: Trial): boolean => {
    if (score > best.found.score) best.found = { score, reports, broke };
    const target = targets[index];
    if (!target) return true;
    const used = new Set(Object.values(bound));
    for (const candidate of mine) {
      if (!KIND[target.find](candidate) || used.has(candidate.id) || !now.get(candidate.id)) continue;
      const next = { ...bound, [target.as]: candidate.id };
      const judged = target.must.map((fact) => judge(resolve(fact, next), now, trials));
      const report = reportOn(target, judged, candidate.id);
      const value = judged.reduce((sum, j) => sum + (j.state === "holds" ? 3 : j.state === "by-eye" ? 2 : 0), 0) / (3 * target.must.length);
      // Facts are listed in the order a student should put them right, so of two equal matches the one further along is meant.
      const along = judged.findIndex((j) => j.state === "no");
      const pulled = judged.find((j) => j.state === "by-eye")?.broke;
      if (report.state === "found") {
        if (search(index + 1, next, [...reports, report], (index + 1) * 10, undefined)) return true;
      } else if (value > 0 && index * 10 + value * 9 + along * 0.01 > best.found.score) {
        best.found = { score: index * 10 + value * 9 + along * 0.01, reports: [...reports, report], broke: pulled };
      }
    }
    return false;
  };

  const done = search(0, {}, [], 0);
  const { reports, broke } = best.found;
  const full = targets.map((t, i): TargetReport => reports[i] ?? { what: t.what, state: i === reports.length ? "missing" : "waiting" });
  if (done) {
    const survived = trials.filter((t) => mine.every((o) => t.shapes.get(o.id)));
    return { status: "done", targets: full, moves: (survived.length ? survived : trials.slice(-6)).slice(0, 3).map(moveOf), tried: trials.length };
  }
  const byEye = full.some((t) => t.state === "by-eye");
  return { status: byEye ? "by-eye" : "not-yet", targets: full, moves: byEye && broke ? [moveOf(broke)] : [], tried: trials.length };
}

function resolve(fact: Relation, bound: Binding): Relation {
  return { rel: fact.rel, value: fact.value, args: fact.args.map((a) => bound[a] ?? a) };
}

function judge(fact: Relation, now: Shapes, trials: readonly Trial[]): Judged {
  const nearly = NEARLY[RELATIONS[fact.rel].unit];
  const off = measure(fact, now);
  if (off === null || off > nearly) return { state: "no" };
  let seen = 0;
  let worst = off;
  let broke: Trial | undefined;
  for (const trial of trials) {
    const then = measure(fact, trial.shapes);
    if (then === null) continue;
    seen += 1;
    if (then > worst) {
      worst = then;
      broke = trial;
    }
  }
  return worst <= EXACT && seen >= ENOUGH ? { state: "holds" } : { state: "by-eye", broke };
}

function reportOn(target: Target, judged: readonly Judged[], id: ObjectId): TargetReport {
  const missing = judged.findIndex((j) => j.state === "no");
  if (missing >= 0) return { what: target.what, state: "missing", say: target.must[missing]!.missing, id };
  if (judged.some((j) => j.state === "by-eye")) return { what: target.what, state: "by-eye", id };
  return { what: target.what, state: "found", id };
}
