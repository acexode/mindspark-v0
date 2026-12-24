import type { CellCheck, ReadingsCheck, RowCheck, TestRecord } from "@/lib/domain/labs/types";
import type { Anion, Cation } from "./ions";
import { acceptedInferences, candidates } from "./key";
import { observe, STEP_IDS, testOf, type Sample, type StepId } from "./reactions";
import { INFERENCES, OBSERVATIONS } from "./words";

/** The most rows a notebook can have: one per step. */
const STEP_SET: ReadonlySet<string> = new Set(STEP_IDS);

/** The notebook as the browser sent it, made safe: known steps and phrases only, each step once, in bench order. */
export function cleanRecords(raw: unknown): TestRecord[] {
  if (!Array.isArray(raw)) return [];
  const byStep = new Map<StepId, TestRecord>();
  for (const entry of raw.slice(0, 60)) {
    const r = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
    if (typeof r.step !== "string" || !STEP_SET.has(r.step)) continue;
    const step = r.step as StepId;
    const observation = OBSERVATIONS[step].some((o) => o.id === r.observation) ? String(r.observation) : null;
    const inference = INFERENCES[step].some((o) => o.id === r.inference) ? String(r.inference) : null;
    byStep.set(step, { step, observation, inference });
  }
  return STEP_IDS.flatMap((id) => byStep.get(id) ?? []);
}

const LOOK_AGAIN: Readonly<Record<ReturnType<typeof testOf>, string>> = {
  water: "Look at the tube again: has the solid gone, and what colour is the liquid?",
  naoh: "Look at the tube again: is there a solid in it, and what colour is it?",
  ammonia: "Look at the tube again: is there a solid in it, and what colour is the liquid above it?",
  acid: "Do the step again and watch for bubbles, a smell or a solid.",
  barium: "Look at the tube again: is it clear, or is there a solid in it?",
  silver: "Look at the tube again: is it clear, or is there a solid in it?",
  iodide: "Look at the tube again: is there a solid in it, and what colour are the solid and the liquid?",
  ring: "Look where the two liquids meet.",
  flame: "Hold the wire in the flame again and look at the edge of the flame.",
  heat: "Heat a fresh portion and watch both the solid and the mouth of the tube.",
};

/** The ions an inference names, read from its id: "zn-al-pb" names three. */
const ION_CODES: ReadonlySet<string> = new Set(["zn", "al", "pb", "ca", "cu", "fe2", "fe3", "nh4", "so4", "so3", "co3", "cl", "no3", "na", "k", "br", "i"]);
/** Two ids are older than the sodium and potassium salts, and say less than their words do. */
const MORE_IONS: Readonly<Record<string, string>> = { "nh4-maybe": "nh4-na-k", "ca-nh4": "ca-nh4-na-k" };
const ionsIn = (id: string) => (MORE_IONS[id] ?? id).split("-").filter((x) => ION_CODES.has(x));

function inferenceReason(chosen: string, accepted: string): string {
  const has = ionsIn(chosen);
  const want = ionsIn(accepted);
  if (has.length > 0 && has.length < want.length && has.every((x) => want.includes(x))) return "That is one possibility, but other ions do the same here. Name every ion it could be.";
  if (has.length > want.length && want.length > 0 && want.every((x) => has.includes(x))) return "You can say more than this. What you saw rules some of these ions out.";
  return "What you saw does not show that. Think about which ions give this result.";
}

function checkRecord(sample: Sample, record: TestRecord): RowCheck {
  const step = record.step;
  const seen = observe(step, sample);
  let observation: CellCheck = { ok: true };
  if (seen === null) observation = { ok: false, reason: "This step does not apply to your salt. Take the row out." };
  else if (!record.observation) observation = { ok: false, reason: "Write what you saw." };
  else if (record.observation !== seen) observation = { ok: false, reason: LOOK_AGAIN[testOf(step)] };

  const accepted = acceptedInferences(step, sample);
  let inference: CellCheck = { ok: true };
  if (!record.inference) inference = { ok: false, reason: "Write what it tells you." };
  else if (!accepted.includes(record.inference)) {
    inference = { ok: false, reason: observation.ok ? inferenceReason(record.inference, accepted[0] ?? "") : "This rests on the observation. Put that right first." };
  }
  return { cells: { observation, inference }, ok: observation.ok && inference.ok };
}

/** The step that shows an ion directly, rather than by ruling the others out. Any one of a list will do. */
const ALKALI: readonly StepId[] = ["naoh.drops", "ammonia.drops"];
const SHOWS: Readonly<Record<Cation | Anion, readonly StepId[]>> = {
  cu2: ALKALI, fe2: ALKALI, fe3: ALKALI, zn2: ALKALI, al3: ALKALI, pb2: ALKALI, ca2: ALKALI,
  nh4: ["naoh.warm"], so4: ["barium.acid"], cl: ["silver.acid"], co3: ["acid.limewater"], so3: ["acid.dichromate"], no3: ["ring.add", "heat.strong"],
  na: ["flame.hold"], k: ["flame.hold"], br: ["silver.acid"], i: ["silver.acid"],
};

const ANION_TESTS: ReadonlySet<string> = new Set(["acid", "barium", "silver", "ring"]);

function evidenceProblems(sample: Sample, done: readonly StepId[]): string[] {
  if (done.length === 0) return ["Your notebook is empty. Choose a reagent, do a test and write it down."];
  const { cations, anions } = candidates(sample, done);
  const problems: string[] = [];
  const direct = (ion: Cation | Anion) => SHOWS[ion].some((s) => done.includes(s));
  if (cations.length > 1) problems.push(done.some((s) => s.startsWith("naoh") || s.startsWith("ammonia")) ? `More than one positive ion still fits what you have seen (${cations.length} do). Another test will separate them.` : "You have not tested for the positive ion yet.");
  else if (!direct(cations[0])) problems.push("Only one positive ion fits so far. Now do the test that shows it directly.");
  if (anions.length > 1) problems.push(!done.some((s) => ANION_TESTS.has(testOf(s))) ? "You have not tested for the negative ion yet." : `More than one negative ion still fits what you have seen (${anions.length} do). Another test will separate them.`);
  else if (!direct(anions[0])) problems.push("Only one negative ion fits so far. Now do the test that shows it directly.");
  return problems;
}

export const cellKey = (step: StepId, cell: string) => `${step}:${cell}`;

export interface NotebookCheck extends ReadingsCheck {
  /** Cells wrong at this or an earlier check: put right later, they earn half. */
  missed: string[];
}

/**
 * Checks every row against the salt in the bottle, and the notebook as a whole: it is complete when each row is
 * right and exactly one positive and one negative ion fit everything seen. A cell right first time earns one mark; one
 * put right after a check earns half.
 */
export function checkNotebook(sample: Sample, records: readonly TestRecord[], missedBefore: readonly string[] = []): NotebookCheck {
  const rows = records.map((r) => checkRecord(sample, r));
  const missed = new Set(missedBefore);
  let earned = 0;
  records.forEach((record, i) => {
    for (const [cell, result] of Object.entries(rows[i].cells)) {
      const key = cellKey(record.step, cell);
      if (!result.ok) missed.add(key);
      else earned += missed.has(key) ? 0.5 : 1;
    }
  });
  // Only steps that were seen rightly count as evidence.
  const evidence = records.filter((_, i) => rows[i].cells.observation.ok).map((r) => r.step);
  const problems = evidenceProblems(sample, evidence);
  return { rows, problems, ok: earned, total: records.length * 2, complete: problems.length === 0 && rows.every((r) => r.ok), missed: [...missed] };
}
