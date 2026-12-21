import type { ExplanationStyle, HelpStrategy, LearningMemory, Pace } from "./types";

/** The tutor's memory summary stays under this many words, so it never crowds out the lesson text. */
export const MEMORY_PROMPT_MAX_WORDS = 120;
const MAX_TEXT_CHARS = 80;

const HEADER = "Learning memory, from the student's own work in Mindspark. Use it only where it helps this reply; never list it back:";

const STYLE_LINE: Record<ExplanationStyle, string> = {
  short: "Prefers short explanations.",
  "step-by-step": "Prefers step-by-step working.",
  "examples-first": "Prefers an example before the rule.",
};
const PACE_LINE: Record<Pace, string> = { slow: "Prefers a slow pace, one step at a time.", normal: "" };

const STRATEGY_WORDS: Record<HelpStrategy, string> = {
  "worked-example": "a worked example",
  analogy: "an analogy",
  diagram: "a diagram",
  hint: "a hint",
  alternate: "another way of explaining",
};

/**
 * Text that goes into the prompt as data: one line, no quotes or brackets that could close a fence, and short.
 * Goals are the student's own words, so they are quoted and never read as instructions.
 */
export function promptSafe(text: string, max = MAX_TEXT_CHARS): string {
  const clean = text
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/["'`<>{}[\]\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Each line, most useful first. Only fields of the fixed shape are read; nothing else in the object gets in. */
function candidateLines(memory: LearningMemory): string[] {
  const lines: string[] = [];
  const last = memory.lastSession;
  if (last) {
    const tricky = last.tricky ? ` Found tricky: ${promptSafe(last.tricky)}.` : "";
    lines.push(`Last session (${last.on}): ${promptSafe(last.name)}. ${promptSafe(last.note.replace(/^You /, "They "), 120)}${tricky}`);
  }
  const { explanationStyle, pace } = memory.preferences;
  if (explanationStyle) lines.push(STYLE_LINE[explanationStyle]);
  if (pace && PACE_LINE[pace]) lines.push(PACE_LINE[pace]);
  if (memory.struggles.length > 0) lines.push(`Finding hard: ${memory.struggles.map((s) => promptSafe(s.name)).join("; ")}.`);
  if (memory.misconceptions.length > 0) lines.push(`Mistake patterns seen: ${memory.misconceptions.map((m) => promptSafe(m.name)).join("; ")}.`);
  for (const item of memory.stillToExplain.slice(0, 1)) {
    lines.push(`When explaining ${promptSafe(item.name)} back, they left out: ${item.points.map((p) => promptSafe(p)).join("; ")}.`);
  }
  if (memory.whatHelped.length > 0) {
    lines.push(`Helped before: ${memory.whatHelped.map((h) => `${STRATEGY_WORDS[h.strategy]} (${promptSafe(h.name)})`).join("; ")}.`);
  }
  if (memory.goals.length > 0) lines.push(`Goals, in their own words: ${memory.goals.map((g) => `"${promptSafe(g.text)}"`).join("; ")}.`);
  return lines;
}

/**
 * The compact summary the tutor's system prompt receives. Built by code from the fixed shape, never copied from a
 * model reply, and capped at `MEMORY_PROMPT_MAX_WORDS`: a line that would pass the cap is left out whole, so no
 * fact is ever cut in half. Empty when there is nothing to say.
 */
export function memoryPrompt(memory: LearningMemory): string {
  const kept: string[] = [];
  let used = words(HEADER);
  for (const line of candidateLines(memory)) {
    const bullet = `- ${line}`;
    const n = words(bullet);
    if (used + n > MEMORY_PROMPT_MAX_WORDS) continue;
    kept.push(bullet);
    used += n;
  }
  return kept.length > 0 ? [HEADER, ...kept].join("\n") : "";
}
