import { lessonText } from "@/lib/domain/teach-back/spec";
import { BREAK, findPhrase, prepare } from "@/lib/domain/teach-back/text";
import type { ValidationIssue } from "./validate";
import type { Lesson } from "./schema";

/**
 * Checks on Teach Me Back key points beyond their shape (the schema does that): every phrase must leave something
 * to match once normalised, a phrase must not belong to two key points, and a common-error phrase should not
 * appear in the lesson's own text, or the lesson itself would be marked wrong.
 */
export function validateTeachBack(lessons: Iterable<Lesson>): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const lesson of lessons) {
    const teachBack = lesson.teachBack;
    if (!teachBack) continue;
    const scope = `${lesson.id} teachBack`;
    const owner = new Map<string, string>();

    for (const point of teachBack.keyPoints) {
      for (const phrase of point.accept) {
        const key = prepare(phrase).filter((t) => t !== BREAK).join(" ");
        if (!key) {
          issues.push({ severity: "error", scope, message: `${point.id}: accept phrase "${phrase}" has nothing to match once normalised` });
          continue;
        }
        const other = owner.get(key);
        if (other && other !== point.id) issues.push({ severity: "error", scope, message: `Accept phrase "${phrase}" is listed under both ${other} and ${point.id}` });
        owner.set(key, point.id);
      }
    }

    const ownWords = prepare(lessonText(lesson));
    for (const error of teachBack.commonErrors) {
      for (const phrase of error.detect) {
        const tokens = prepare(phrase);
        if (tokens.every((t) => t === BREAK)) {
          issues.push({ severity: "error", scope, message: `Common error phrase "${phrase}" has nothing to match once normalised` });
        } else if (findPhrase(ownWords, tokens) >= 0) {
          issues.push({ severity: "warning", scope, message: `Common error phrase "${phrase}" appears in the lesson's own text, so a student quoting the lesson would be flagged` });
        }
      }
    }
  }
  return issues;
}
