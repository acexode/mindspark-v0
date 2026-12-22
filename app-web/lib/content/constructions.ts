import type { Construction } from "./construction-schema";
import { getContentIndex, idSlug } from "./loader";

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
