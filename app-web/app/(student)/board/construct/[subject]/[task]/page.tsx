import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ConstructionRoom } from "@/features/board/components/construction-room";
import { toPublicConstruction, type Construction } from "@/lib/content/construction-schema";
import { constructionFor, constructionHref, getConstructionsForSubject, resolveConstruction, subtopicForClass } from "@/lib/content/constructions";
import { subjectSuits } from "@/lib/content/curriculum-fit";
import { getQuestionById, getSubject, getSubtopic, idSlug } from "@/lib/content/loader";
import { readConstructions, roomFor, stepObjects, withTrueStart } from "@/lib/domain/board/constructions";
import { structureProblem } from "@/lib/domain/board/geometry/build";
import { emptyDoc, type BoardLink } from "@/lib/domain/board/types";
import { boardAccess } from "@/lib/server/board/access";
import { getBoard, linkedId } from "@/lib/server/board/store";

type Params = Promise<{ subject: string; task: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { subject, task } = await params;
  return { title: resolveConstruction(subject, task)?.title ?? "Construction" };
}

/** Opened from a theory question about this very task that the student is still answering. */
function isAnswering(task: Construction, questionId: string | undefined): boolean {
  const question = questionId ? getQuestionById(questionId) : null;
  return question?.type === "theory" && constructionFor(question)?.href === constructionHref(task);
}

export default async function ConstructionPage({ params, searchParams }: { params: Params; searchParams: Promise<{ answer?: string }> }) {
  const access = await boardAccess();
  if (!access.ok) redirect("/onboarding");
  const slugs = await params;
  const task = resolveConstruction(slugs.subject, slugs.task);
  const subject = task && getSubject(task.subjectId);
  if (!task || !subject || !subjectSuits(subject, access.profile)) notFound();

  const answering = isAnswering(task, (await searchParams).answer);

  const link: BoardLink = { kind: "construction", ref: task.id };
  const id = linkedId(link);
  const saved = await getBoard(access.profileId, id);
  // The task may have been edited since: its own objects always come from the content file.
  const kept = saved ? withTrueStart(task.start, saved.doc.geo) : task.start;
  const geo = structureProblem(kept) ? task.start : kept;

  const records = readConstructions(access.profile.constructions);
  const all = getConstructionsForSubject(task.subjectId);
  const after = [...all.filter((t) => t.order > task.order), ...all].find((t) => t.id !== task.id && !records[t.id]?.doneOn);

  return (
    <ConstructionRoom
      key={task.id}
      task={toPublicConstruction(task)}
      start={{ id, rev: saved?.rev ?? 0, link, doc: { ...emptyDoc("plain"), geo } }}
      room={roomFor(task.solution)}
      answering={answering}
      seen={answering ? [] : task.steps.slice(0, records[task.id]?.steps ?? 0).map((s) => ({ text: s.text, objects: stepObjects(task.solution, task.start, s.adds) }))}
      subtopicName={getSubtopic(subtopicForClass(task, access.profile.classLevel))?.subtopic.name ?? "constructions"}
      doneBefore={Boolean(records[task.id]?.doneOn)}
      back={{ href: `/board/construct/${idSlug(task.subjectId)}`, label: "All constructions" }}
      next={after ? { href: constructionHref(after), title: after.title } : null}
    />
  );
}
