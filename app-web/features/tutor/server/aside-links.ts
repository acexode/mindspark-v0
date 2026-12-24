import "server-only";
import { getSubtopic, getWorkedExamples, idSlug } from "@/lib/content/loader";
import { learnHref } from "@/lib/content/navigation";
import { saysStuck, type TutorAsideLink } from "@/lib/domain/tutor/aside-links";
import type { TutorContext } from "@/lib/domain/tutor/fallback";
import { pickExample } from "@/lib/domain/worked-examples/walked";
import { linksFor, whyStuck } from "@/lib/server/knowledge-graph/service";
import { misconceptionFor, remedyWalkthrough } from "@/lib/server/misconceptions/service";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { walkedExampleIds } from "@/lib/server/worked-examples/walked";
import type { TutorRequest } from "./request";

/**
 * What to link under this reply, decided by code from the request and the student's own records:
 * - Why am I stuck?, when the student's message says they are stuck and the search finds something earlier;
 * - a worked example, in explain mode, when the subtopic (or the mistake being fixed) has one.
 * Nothing for an off-topic redirect, a skill's turn or a question about one bank question.
 */
export async function asideLinksFor(request: TutorRequest, context: TutorContext, source: string): Promise<TutorAsideLink[]> {
  if (source === "scope" || context.skill || context.question || !context.subtopicId) return [];
  const links: TutorAsideLink[] = [];
  const subtopicId = context.subtopicId;

  if (saysStuck(context.userMessage)) {
    const [cause] = whyStuck(await readProfileOrDefault(), subtopicId);
    const own = linksFor(subtopicId);
    if (cause && own) {
      links.push({
        kind: "stuck",
        title: `Why am I stuck on ${context.subtopicName ?? "this"}?`,
        detail: cause.placedPast ? `Start with ${cause.name}, which your placement check skipped` : cause.kind === "untested" ? `Start with ${cause.name}, which you have not opened yet` : `Start with ${cause.name} (${cause.score}%)`,
        href: own.stuckHref,
      });
    }
  }

  if (context.mode === "explain") {
    const example = await exampleLink(subtopicId, request.misconceptionId);
    if (example) links.push(example);
  }
  return links;
}

async function exampleLink(subtopicId: string, misconceptionId: string | undefined): Promise<TutorAsideLink | null> {
  const misconception = misconceptionId ? misconceptionFor(await readProfileOrDefault(), misconceptionId) : null;
  const remedy = misconception ? remedyWalkthrough(misconception) : null;
  if (remedy) return { kind: "example", title: `Worked example: ${remedy.title}`, detail: "See it done, one step at a time", href: remedy.href };

  const examples = getWorkedExamples(subtopicId);
  const entry = getSubtopic(subtopicId);
  if (examples.length === 0 || !entry) return null;
  const walked = await walkedExampleIds(entry.subject.id);
  const example = pickExample(examples, walked);
  if (!example) return null;
  const base = learnHref(entry.subject, entry.topic, entry.subtopic);
  return {
    kind: "example",
    title: `Worked example: ${example.title}`,
    detail: walked.has(example.id) ? "You walked through this one before" : "See it done, one step at a time",
    href: `${base}/examples/${idSlug(example.id)}`,
  };
}
