/**
 * A line of a worked example that is only words, such as `\text{Each payment is ₦11,500}`, or null when it has any
 * maths. Set as maths, such a line cannot wrap and runs off a phone; set as words, it reads as a sentence.
 */
export function wordsLine(latex: string): string | null {
  const words = /^\s*\\text\{([^{}\\$]+)\}\s*$/.exec(latex)?.[1]?.trim();
  return words && /\s/.test(words) ? words : null;
}
