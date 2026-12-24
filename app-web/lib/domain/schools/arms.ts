import { textProblem, tidy } from "@/lib/domain/classes/words";

export const MAX_ARM = 20;
export const MAX_ARMS = 15;
export const MAX_CLASSES = 150;

/** "A, B, C" or "Gold / Blue" or "A B C", each once. Nothing typed means one class with no arm. */
export function readArms(raw: string): string[] {
  const text = raw.replace(/\s*\n\s*/g, ",");
  const words = text.split(/[,;/]/).map(tidy);
  const parts = words.length === 1 && /^\S( \S)+$/.test(words[0]!) ? words[0]!.split(" ") : words;
  const seen = new Set<string>();
  return parts.filter((arm) => arm && !seen.has(arm.toLowerCase()) && seen.add(arm.toLowerCase()));
}

export const armProblem = (arm: string): string | null => (arm === "" ? null : textProblem(arm, `"${arm.slice(0, MAX_ARM)}"`, MAX_ARM, 1));

export interface PlannedClass {
  level: string;
  arm: string;
}

/** Every ticked level with every arm, in the country's order, leaving out classes the school already has. */
export function planClasses(ticked: readonly string[], arms: readonly string[], existing: readonly PlannedClass[], levels: readonly string[]): { add: PlannedClass[]; there: PlannedClass[] } {
  const key = ({ level, arm }: PlannedClass) => `${level}|${arm.toLowerCase()}`;
  const have = new Set(existing.map(key));
  const all = levels.filter((l) => ticked.includes(l)).flatMap((level) => (arms.length > 0 ? arms : [""]).map((arm) => ({ level, arm })));
  return { add: all.filter((c) => !have.has(key(c))), there: all.filter((c) => have.has(key(c))) };
}
