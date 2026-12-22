/**
 * Teach me works a similar example, never the student's own question. Pure: content in, a choice out.
 *
 * A worked example from the subtopic comes first (it shows every step and why); without one, a reviewed bank question
 * with its explanation. Anything that reads like the student's own question is skipped: a student who copied a bank
 * question as homework must not get that very question worked for them.
 */
export interface WorkedOption {
  id: string;
  title: string;
  problem: string;
  steps: ReadonlyArray<{ math: string; why: string }>;
  answer: string;
  check?: string;
}

export interface BankOption {
  id: string;
  stem: string;
  answerLabel: string;
  explanation: string;
}

export type TeachExample = ({ kind: "worked" } & WorkedOption) | ({ kind: "bank" } & BankOption);

const tokens = (text: string) => new Set(text.toLowerCase().replace(/\\[a-z]+/g, " ").match(/[a-z]{3,}|\d+(?:\.\d+)?/g) ?? []);

/** How alike two texts are, by shared words and numbers (Jaccard, 0 to 1). */
export function likeness(a: string, b: string): number {
  const x = tokens(a);
  const y = tokens(b);
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  for (const t of x) if (y.has(t)) shared += 1;
  return shared / (x.size + y.size - shared);
}

/** Above this the texts are the same question, perhaps reworded or with a number changed. */
export const SAME_QUESTION = 0.6;

export function isSameQuestion(a: string, b: string): boolean {
  return likeness(a, b) >= SAME_QUESTION;
}

/** The example to teach from, or null. `turn` moves on to the next example each time Teach me is asked again. */
export function pickTeachExample(question: string, worked: readonly WorkedOption[], bank: readonly BankOption[], turn = 0): TeachExample | null {
  const examples: TeachExample[] = [
    ...worked.filter((w) => !isSameQuestion(question, w.problem)).map((w) => ({ kind: "worked" as const, ...w })),
    ...bank.filter((b) => b.explanation.trim().length > 0 && !isSameQuestion(question, b.stem)).map((b) => ({ kind: "bank" as const, ...b })),
  ];
  if (examples.length === 0) return null;
  return examples[turn % examples.length]!;
}

/** The example as text, for the model (trusted content) and for the leak check (its numbers may be repeated). */
export function exampleText(example: TeachExample): string {
  if (example.kind === "worked") {
    const steps = example.steps.map((s, i) => `${i + 1}. $${s.math}$ (${s.why})`).join("\n");
    return `Example: ${example.problem}\n${steps}\nAnswer: $${example.answer}$${example.check ? `\nCheck: ${example.check}` : ""}`;
  }
  return `Example: ${example.stem}\nAnswer: ${example.answerLabel}\nExplanation: ${example.explanation}`;
}
