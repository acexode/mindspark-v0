/**
 * Mastery changes in words, for the line under an answer and the session summary. Pure.
 * A change of nothing is said as such ("stays at 0%"), never as "+0".
 */

/** "+5", "−3" (a true minus sign) or "0". */
export function signedDelta(delta: number): string {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `\u2212${Math.abs(delta)}`;
  return "0";
}

/** "Mastery +5 → 45%", "Mastery −3 → 42%", or "Mastery stays at 0%" when nothing moved. */
export function describeMasteryChange(delta: number, score: number): string {
  if (delta === 0) return `Mastery stays at ${score}%`;
  return `Mastery ${signedDelta(delta)} \u2192 ${score}%`;
}
