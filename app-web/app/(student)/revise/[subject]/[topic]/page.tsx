import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLesson, getRevisionCard, idSlug, resolveSubjectSlug, resolveTopicSlug } from "@/lib/content/loader";
import { filterTopicsForClass, isYearGated } from "@/lib/content/class-visibility";
import { citedSubtopicIds } from "@/lib/content/revision-schema";
import { cardForSubtopics } from "@/lib/domain/revision/for-class";
import { EmptyState } from "@/components/ui/empty-state";
import { RevisionSheet } from "@/features/revision/components/revision-sheet";
import { readProfileOrDefault } from "@/lib/server/profile/store";

type Params = Promise<{ subject: string; topic: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { subject: subjectSlug, topic: topicSlug } = await params;
  const subject = resolveSubjectSlug(subjectSlug);
  const topic = subject ? resolveTopicSlug(subject, topicSlug) : null;
  return { title: topic && subject ? `${topic.name} revision card · ${subject.name}` : "Revision card" };
}

export default async function RevisePage({ params }: { params: Params }) {
  const { subject: subjectSlug, topic: topicSlug } = await params;
  const profile = await readProfileOrDefault();
  const subject = resolveSubjectSlug(subjectSlug, profile.educationLevel);
  if (!subject) notFound();
  const rawTopic = resolveTopicSlug(subject, topicSlug);
  if (!rawTopic) notFound();
  const topic = (isYearGated(subject) ? filterTopicsForClass([rawTopic], profile.classLevel) : [rawTopic])[0];
  if (!topic) notFound();

  const topicHref = `/library/${subjectSlug}/${topicSlug}`;
  const written = getRevisionCard(topic.id);
  const card = written && cardForSubtopics(written, topic.subtopics);
  if (!card) {
    return (
      <section className="page">
        <EmptyState
          title={`No revision card for ${topic.name} yet`}
          description="Revision cards are being written topic by topic. The lessons cover everything in the meantime."
          actionLabel={`Back to ${topic.name}`}
          actionHref={topicHref as never}
        />
      </section>
    );
  }

  const cited = new Set(citedSubtopicIds(card));
  const sources = [...topic.subtopics]
    .sort((a, b) => a.order - b.order)
    .filter((s) => cited.has(s.id) && getLesson(s.id))
    .map((s) => ({ name: s.name, href: `/learn/${subjectSlug}/${topicSlug}/${idSlug(s.id)}` }));

  return (
    <div className="page rev-page" style={{ ["--accent" as string]: subject.accentColor }}>
      <RevisionSheet card={card} subjectName={subject.name} topicHref={topicHref} sources={sources} />
    </div>
  );
}
