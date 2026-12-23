import type { Construction } from "./construction-schema";
import { getContentIndex, idSlug } from "./loader";
import type { Question } from "./schema";

export function getConstruction(id: string): Construction | null {
  return getContentIndex().constructionById?.get(id) ?? null;
}

/** In teaching order. */
export function getConstructionsForSubject(subjectId: string): Construction[] {
  // Optional chaining: test doubles of the content index often leave the newer maps out.
  return [...(getContentIndex().constructionById?.values() ?? [])].filter((c) => c.subjectId === subjectId);
}

export function getConstructionsForTopic(topicId: string): Construction[] {
  return getConstructionsForSubject(topicId.split(".").slice(0, 2).join(".")).filter((c) => [c.subtopicId, ...c.alsoOn].some((id) => id.startsWith(`${topicId}.`)));
}

/** The task at `/board/construct/<subject-slug>/<slug>`. */
export function resolveConstruction(subjectSlug: string, slug: string): Construction | null {
  return [...(getContentIndex().constructionById?.values() ?? [])].find((c) => idSlug(c.subjectId) === subjectSlug && idSlug(c.id) === slug) ?? null;
}

export function constructionHref(task: Pick<Construction, "id" | "subjectId">): string {
  return `/board/construct/${idSlug(task.subjectId)}/${idSlug(task.id)}`;
}

type Asked = Pick<Question, "subtopicId" | "stem" | "examMeta">;
const EXAM_BOARDS: ReadonlySet<string> = new Set(["WAEC", "NECO", "JAMB"]);

/** A stem as plain words: no maths marks, "60^\\circ" as "60°", single spaces, small letters. */
const plain = (text: string) =>
  text
    .replace(/\$/g, "")
    .replace(/\s*\^?\s*\{?\s*\\circ\s*\}?/g, "°")
    .replace(/\\(?:angle|text)\b/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();

/** Whether an exam-board question in one of the task's subtopics uses one of its phrases, from the start of a word. */
export function constructionMatchesQuestion(task: Pick<Construction, "subtopicId" | "alsoOn" | "practiceMatch">, question: Asked): boolean {
  if (!EXAM_BOARDS.has(question.examMeta.board)) return false;
  if (![task.subtopicId, ...task.alsoOn].includes(question.subtopicId)) return false;
  const stem = ` ${plain(question.stem)}`;
  return task.practiceMatch.some((phrase) => {
    const at = stem.indexOf(plain(phrase));
    return at > 0 && !/[a-z0-9]/.test(stem[at - 1]!);
  });
}

/** The task a question is about. When two could fit, none does: a wrong link is worse than no link. */
export function constructionFor(question: Asked): { title: string; href: string } | undefined {
  const fits = getConstructionsForSubject(question.subtopicId.split(".").slice(0, 2).join(".")).filter((t) => constructionMatchesQuestion(t, question));
  return fits.length === 1 ? { title: fits[0]!.title, href: constructionHref(fits[0]!) } : undefined;
}
