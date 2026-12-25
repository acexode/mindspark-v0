"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRef, useState, type ReactNode } from "react";
import type {
  ContentBlock,
  Passage,
  PublicLesson,
  PublicQuestion,
} from "@/lib/content/schema";
import { ContentBlockView } from "./content-block";
import { QuestionCard } from "@/features/practice/components/question-card";
import { WithPassage } from "@/features/practice/components/with-passage";
import { recordLessonVisit } from "@/features/learning/server/actions";
import { useEffect } from "react";
import { LessonTutor } from "@/features/tutor/components/lesson-tutor";
import { ReadingBar } from "./reading-bar";
import { ReviseLink } from "@/features/revision/components/revise-link";
import { ReadAloud } from "./read-aloud/read-aloud";
import { StudyToolsMenu, type StudyTool } from "@/features/skills/components/study-tools-menu";
import { StuckOffers } from "@/features/knowledge-graph/components/stuck-offers";
import { SelectionMenu } from "@/features/skills/components/selection-menu";

interface AdjacentUnit {
  name: string;
  href: string;
}

interface LessonPlayerProps {
  lesson: PublicLesson;
  checkQuestions: PublicQuestion[];
  /** Passage id → passage, for quick checks about one. */
  passages?: Record<string, Passage>;
  subjectId: string;
  subjectName: string;
  topicName: string;
  subtopicName: string;
  practiceHref: string;
  /** The topic's revision card, when it has one. */
  reviseHref?: string | null;
  /** Skills that work on this lesson (handwritten notes, sticky notes, …). */
  studyTools?: StudyTool[];
  /** The tutor's "/" palette: the student's skill level and the lesson skills ready here. */
  tutorSkills?: React.ComponentProps<typeof LessonTutor>["skills"];
  breadcrumb: { subjectHref: string; topicHref: string };
  /** "Library" for secondary, "Courses" for undergraduates — matches the sidebar. */
  catalogueLabel?: string;
  /** This unit's position within its module, e.g. { index: 2, total: 5 }. */
  unitPosition?: { index: number; total: number } | null;
  prevUnit?: AdjacentUnit | null;
  nextUnit?: AdjacentUnit | null;
  /** Deep link into the full tutor with this unit preselected. */
  fullTutorHref?: string;
  /** The subtopic's worked examples, after the lesson body; absent when it has none. */
  workedExamples?: ReactNode;
  /** The Teach Me Back invitation, after the last check; absent when the lesson cannot offer it. */
  teachBack?: ReactNode;
}

export function LessonPlayer({
  lesson,
  checkQuestions,
  passages,
  subjectId,
  subjectName,
  topicName,
  subtopicName,
  practiceHref,
  reviseHref,
  studyTools = [],
  tutorSkills,
  breadcrumb,
  catalogueLabel = "Library",
  unitPosition,
  prevUnit,
  nextUnit,
  fullTutorHref,
  workedExamples,
  teachBack,
}: LessonPlayerProps) {
  const [completedChecks, setCompletedChecks] = useState<string[]>([]);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Reading goes on without a connection; only this note of the visit is lost.
    recordLessonVisit(subjectId, lesson.subtopicId).catch(() => {});
  }, [subjectId, lesson.subtopicId]);

  const checkCount = lesson.blocks.filter((b) => b.type === "check").length;
  // The marks just made decide whether anything is offered, so it waits for the last check.
  const askedChecks = checkQuestions.filter((q) => lesson.blocks.some((b) => b.type === "check" && b.questionId === q.id));
  const checksDone = askedChecks.length > 0 && askedChecks.every((q) => completedChecks.includes(q.id));

  return (
    <>
      <ReadingBar
        crumbs={[
          { label: catalogueLabel, href: "/library" },
          { label: subjectName, href: breadcrumb.subjectHref },
          { label: topicName, href: breadcrumb.topicHref },
          { label: subtopicName },
        ]}
        position={
          unitPosition
            ? `Unit ${unitPosition.index} of ${unitPosition.total}`
            : undefined
        }
        actions={<ReadAloud key={lesson.subtopicId} lesson={lesson} checkQuestions={checkQuestions} />}
      />
      <article className="lesson">
        <header className="lesson-header">
          <h1>{lesson.title}</h1>
          <div className="lesson-meta-row">
            <p className="lesson-meta">
              {lesson.estimatedMinutes} min read · {lesson.objectiveIds.length}{" "}
              objectives
              {checkCount > 0 &&
                ` · ${completedChecks.length}/${checkCount} checks done`}
            </p>
            <div className="lesson-tools">
              {studyTools.length > 0 && <StudyToolsMenu tools={studyTools} />}
              {reviseHref && <ReviseLink href={reviseHref} label={`Revise ${topicName}`} />}
            </div>
          </div>
        </header>

        <div className="lesson-body" ref={bodyRef}>
          {lesson.blocks.map((block, index) => (
            // Read aloud finds each block by its index; the wrapper is display: contents.
            <div key={index} className="speak-block" data-speak-block={index}>
              <LessonBlock
                block={block}
                checkQuestions={checkQuestions}
                passages={passages}
                onCheckAnswered={(id) =>
                  setCompletedChecks((current) =>
                    current.includes(id) ? current : [...current, id],
                  )
                }
              />
            </div>
          ))}
        </div>

        <SelectionMenu
          containerRef={bodyRef}
          subtopicId={lesson.subtopicId}
          lessonNotesHref={tutorSkills?.open?.find((skill) => skill.id === "sticky-notes")?.href}
        />

        {checksDone && <StuckOffers subtopicIds={[lesson.subtopicId, ...askedChecks.map((q) => q.subtopicId)]} />}

        {workedExamples}

        {teachBack}

        <LessonTutor
          scope={{ subjectName, subtopicId: lesson.subtopicId }}
          heading={`Ask about ${subtopicName}`}
          fullTutorHref={fullTutorHref}
          skills={tutorSkills}
        />

        <footer className="lesson-footer">
          <p>Ready to prove it? Practice is where mastery is earned.</p>
          <Link className="btn btn--primary" href={practiceHref as Route}>
            Practise {subtopicName}
          </Link>
        </footer>

        {(prevUnit || nextUnit) && (
          <nav className="lesson-unit-nav" aria-label="Unit navigation">
            {prevUnit ? (
              <Link
                href={prevUnit.href as Route}
                className="btn btn--secondary"
              >
                ← {prevUnit.name}
              </Link>
            ) : (
              <span />
            )}
            {nextUnit && (
              <Link
                href={nextUnit.href as Route}
                className="btn btn--secondary"
              >
                {nextUnit.name} →
              </Link>
            )}
          </nav>
        )}
      </article>
    </>
  );
}

function LessonBlock({
  block,
  checkQuestions,
  passages,
  onCheckAnswered,
}: {
  block: ContentBlock;
  checkQuestions: PublicQuestion[];
  passages?: Record<string, Passage>;
  onCheckAnswered: (questionId: string) => void;
}) {
  if (block.type === "check") {
    const question = checkQuestions.find((q) => q.id === block.questionId);
    if (!question) return null;
    return (
      <section className="lesson-check">
        <h3>Quick check</h3>
        <WithPassage question={question} passages={passages} stacked>
          <QuestionCard
            question={question}
            onAnswered={() => onCheckAnswered(question.id)}
            surface="lesson"
            compact
          />
        </WithPassage>
      </section>
    );
  }

  return <ContentBlockView block={block} />;
}
