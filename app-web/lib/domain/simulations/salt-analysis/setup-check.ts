import type { SaltSetup } from "@/lib/content/lab-setups";
import { saltById, saltName, type Salt } from "./ions";
import { candidates } from "./key";
import { observe, stepsOf, type StepId, type TestId } from "./reactions";

/** Every step that can be done on this salt with these tests, in bench order: what a thorough student ends up with. */
export function everyStep(sample: Salt, tests: readonly TestId[]): StepId[] {
  const done = new Set<StepId>();
  for (const test of tests) {
    // Each pass can open the next step in the same tube.
    for (let i = 0; i < 4; i += 1) for (const step of stepsOf(test, sample, done)) if (observe(step, sample) !== null) done.add(step);
  }
  return [...done];
}

/** Whether the tests laid out can name every salt the bottle may hold, with reagents that do not mislead. */
export function saltSetupIssues(setup: SaltSetup): string[] {
  const issues: string[] = [];
  if (new Set(setup.salts).size !== setup.salts.length) issues.push("setup: a salt is listed twice");
  if (setup.tests[0] !== "water") issues.push("setup: tests must start with water, to make the solution");
  const salts = setup.salts.flatMap((id) => saltById(id) ?? []);
  if (setup.barium === "chloride" && salts.some((s) => s.cation === "pb2")) issues.push("setup: with a lead salt use barium nitrate (barium chloride precipitates lead chloride, a false sulphate)");
  if (setup.barium === "nitrate" && salts.some((s) => s.anion === "so3")) issues.push("setup: with a sulphite use barium chloride and hydrochloric acid (nitric acid turns sulphite into sulphate)");
  if (setup.tests.includes("ring") && salts.some((s) => s.anion === "br" || s.anion === "i")) issues.push("setup: leave out the ring test with a bromide or iodide (concentrated sulphuric acid turns them brown by itself)");
  for (const s of salts) {
    if (setup.tests.includes("heat") && !s.heat) issues.push(`setup: ${saltName(s)} has no heating result; leave out the heat test or the salt`);
    const left = candidates(s, everyStep(s, setup.tests));
    if (left.cations.length !== 1 || left.anions.length !== 1) issues.push(`setup: these tests cannot name ${saltName(s)}; still possible: ${[...left.cations, ...left.anions].join(", ")}`);
  }
  return issues;
}
