/**
 * The few words people write that others in a class see: a teacher's name and school, class and test titles, and the name
 * a student joins with. Short, plain, and not a way to pass on contact details: Mindspark has no messaging.
 */
export const LIMITS = { teacherName: 60, school: 80, className: 40, testTitle: 60, studentName: 40 } as const;

const CONTACT = /https?:|www\.|\b[\w-]+\.(?:com|net|org|ng|co|io|me|ly|app)\b|@|(?:\d[\s().-]*){7,}/i;

/** Control and bidirectional characters out, runs of spaces to one. */
export function tidy(raw: unknown): string {
  return (typeof raw === "string" ? raw : "").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim();
}

/** Why this text cannot be used, or null. `what` names it at the start of a sentence, e.g. "The class name". */
export function textProblem(text: string, what: string, max: number, min = 2): string | null {
  if (text.length < min) return `${what} needs at least ${min} letters.`;
  if (text.length > max) return `${what} can be ${max} characters at most.`;
  if (CONTACT.test(text)) return `${what} can't hold a link, a phone number or an @name.`;
  return null;
}
