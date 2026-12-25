"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ContentBlockView } from "@/features/lesson/components/content-block";
import { ReadAloud } from "@/features/lesson/components/read-aloud/read-aloud";
import { ReadingBar } from "@/features/lesson/components/reading-bar";
import { QuestionCardView } from "@/features/practice/components/question-card-view";
import { WithPassage } from "@/features/practice/components/with-passage";
import { ReviseLink } from "@/features/revision/components/revise-link";
import { addressOf } from "@/lib/domain/offline/address";
import { checksOf, isUniversity, questionsOf, withoutKey, type LessonPlace } from "@/lib/domain/offline/study";
import type { OfflinePack } from "@/lib/domain/offline/types";
import type { PublicLesson } from "@/lib/content/schema";
import { record } from "../device";
import { markHere } from "./mark";
import { OfflineLink, useScreen } from "./navigation";

/** A saved lesson, read as it is online. Its quick checks are marked here and sent later. */
export function LessonScreen({ pack, place, lesson }: { pack: OfflinePack; place: LessonPlace; lesson: PublicLesson }) {
  const heading = useScreen<HTMLHeadingElement>(lesson.title);
  const at = { subject: pack.subject.slug, topic: pack.topic.slug };
  const { subtopicId, name, slug } = place.lesson;
  const checks = useMemo(() => checksOf(pack, place.lesson).map(withoutKey), [pack, place.lesson]);
  const [done, setDone] = useState<string[]>([]);

  const noted = useRef(false);
  useEffect(() => {
    if (noted.current) return;
    noted.current = true;
    // Reading matters more than the note of it: nothing is said if it can't be kept.
    record({ k: "lesson", sub: subtopicId }).catch(() => {});
  }, [subtopicId]);

  return (
    <div className="lesson-page ofl-lesson" style={{ ["--accent" as string]: pack.subject.accentColor }}>
      <ReadingBar
        link={OfflineLink}
        tutor={false}
        crumbs={[
          { label: "Saved", href: "/offline" },
          { label: pack.subject.name, href: addressOf({ kind: "subject", subject: at.subject }) },
          { label: pack.topic.name, href: addressOf({ kind: "topic", ...at }) },
          { label: name },
        ]}
        position={`${isUniversity(pack.subject.id) ? "Unit" : "Lesson"} ${place.number} of ${place.total}`}
        actions={<ReadAloud lesson={lesson} checkQuestions={checks} />}
      />
      <article className="lesson">
        <header className="lesson-header">
          <h1 ref={heading} tabIndex={-1}>
            {lesson.title}
          </h1>
          <div className="lesson-meta-row">
            <p className="lesson-meta">
              {lesson.estimatedMinutes} min read
              {checks.length > 0 && ` \u00b7 ${done.length}/${checks.length} checks done`}
            </p>
            {pack.revision && (
              <div className="lesson-tools">
                <ReviseLink href={addressOf({ kind: "revise", ...at })} label={`Revise ${pack.topic.name}`} link={OfflineLink} />
              </div>
            )}
          </div>
        </header>

        <div className="lesson-body">
          {lesson.blocks.map((block, index) => {
            if (block.type !== "check")
              return (
                // Read aloud finds each block by its index.
                <div key={index} className="speak-block" data-speak-block={index}>
                  <ContentBlockView block={block} />
                </div>
              );
            const question = checks.find((entry) => entry.id === block.questionId);
            return question ? (
              <div key={index} className="speak-block" data-speak-block={index}>
                <section className="lesson-check">
                  <h3>Quick check</h3>
                  <WithPassage question={question} passages={pack.passages} stacked>
                    <QuestionCardView
                      question={question}
                      surface="lesson"
                      compact
                      submit={(id, answer, context) => markHere(pack, id, answer, context)}
                      onAnswered={() => setDone((now) => (now.includes(question.id) ? now : [...now, question.id]))}
                    />
                  </WithPassage>
                </section>
              </div>
            ) : null;
          })}
        </div>

        {questionsOf(pack, subtopicId).length > 0 && (
          <footer className="lesson-footer">
            <p>Ready to prove it? Practice works here too.</p>
            <OfflineLink className="btn btn--primary" href={addressOf({ kind: "practice", ...at, lesson: slug })}>
              Practise {name}
            </OfflineLink>
          </footer>
        )}

        {(place.before || place.after) && (
          <nav className="lesson-unit-nav" aria-label="Other lessons">
            {place.before ? (
              <OfflineLink className="btn btn--secondary" href={addressOf({ kind: "lesson", ...at, lesson: place.before.slug })}>
                {"\u2190"} {place.before.name}
              </OfflineLink>
            ) : (
              <span />
            )}
            {place.after && (
              <OfflineLink className="btn btn--secondary" href={addressOf({ kind: "lesson", ...at, lesson: place.after.slug })}>
                {place.after.name} {"\u2192"}
              </OfflineLink>
            )}
          </nav>
        )}
      </article>
    </div>
  );
}
