"use client";

import { LockSimple } from "@phosphor-icons/react";
import { ReviseLink } from "@/features/revision/components/revise-link";
import { addressOf } from "@/lib/domain/offline/address";
import { questionsOf } from "@/lib/domain/offline/study";
import type { OfflinePack } from "@/lib/domain/offline/types";
import { useOffline } from "../device";
import { OfflineLink, useScreen } from "./navigation";

/** A saved topic: its lessons in order, practice and the revision card. No marks are shown: this page can't know them. */
export function TopicScreen({ pack }: { pack: OfflinePack }) {
  const heading = useScreen<HTMLHeadingElement>(pack.topic.name);
  const at = { subject: pack.subject.slug, topic: pack.topic.slug };
  const first = pack.lessons.find((entry) => entry.lesson);

  return (
    <section className="page topic-page ofl-page" style={{ ["--accent" as string]: pack.subject.accentColor }}>
      <header className="ofl-head">
        <TopicCrumbs pack={pack} />
        <h1 ref={heading} tabIndex={-1}>
          {pack.topic.name}
        </h1>
        <p>{pack.topic.summary}</p>
        <div className="header-actions">
          {first && (
            <OfflineLink className="primary-action" href={addressOf({ kind: "lesson", ...at, lesson: first.slug })}>
              Start reading
            </OfflineLink>
          )}
          {pack.questions.length > 0 && (
            <OfflineLink className={first ? "secondary-action" : "primary-action"} href={addressOf({ kind: "practice", ...at, lesson: null })}>
              Practise this topic
            </OfflineLink>
          )}
          {pack.revision && <ReviseLink href={addressOf({ kind: "revise", ...at })} link={OfflineLink} />}
        </div>
      </header>

      <ol className="lesson-list">
        {pack.lessons.map((entry, index) => {
          const questions = questionsOf(pack, entry.subtopicId).length;
          return (
            <li key={entry.subtopicId} className="lesson-row ofl-lesson-row">
              <span className="outline-number" aria-hidden>
                {index + 1}
              </span>
              <div className="lesson-row-body">
                <h2>{entry.name}</h2>
                <p>{entry.lesson ? `${entry.lesson.estimatedMinutes} min read` : "No lesson yet"}</p>
              </div>
              <div className="lesson-row-actions">
                {entry.lesson && (
                  <OfflineLink className="secondary-action" href={addressOf({ kind: "lesson", ...at, lesson: entry.slug })}>
                    Read<span className="sr-only"> {entry.name}</span>
                  </OfflineLink>
                )}
                {questions > 0 && (
                  <OfflineLink className="secondary-action" href={addressOf({ kind: "practice", ...at, lesson: entry.slug })}>
                    <span>
                      Practise<span className="sr-only"> {entry.name}</span> ({questions})
                    </span>
                  </OfflineLink>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function TopicCrumbs({ pack }: { pack: OfflinePack }) {
  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <OfflineLink href="/offline">Saved</OfflineLink>
      <span aria-hidden>/</span>
      <OfflineLink href={addressOf({ kind: "subject", subject: pack.subject.slug })}>{pack.subject.name}</OfflineLink>
      <span aria-hidden>/</span>
      <span>{pack.topic.name}</span>
    </nav>
  );
}

/** A topic whose turn has not come. It can still be opened here, by passing the one before it. */
export function LockedScreen({ pack }: { pack: OfflinePack }) {
  const heading = useScreen<HTMLHeadingElement>(`${pack.topic.name} is locked`);
  const { saved } = useOffline();
  const before = saved.find((topic) => topic.id === pack.lockedBy?.topicId);

  return (
    <section className="page ofl-page">
      <header className="ofl-head">
        <TopicCrumbs pack={pack} />
        <h1 ref={heading} tabIndex={-1}>
          {pack.topic.name}
        </h1>
      </header>
      <div className="ofl-locked">
        <LockSimple size={24} weight="duotone" aria-hidden />
        <div>
          <h2>Opens after {pack.lockedBy?.name}</h2>
          <p>
            Score {pack.passMark ?? 50}% or more when you practise the whole of {pack.lockedBy?.name}, and this topic opens straight away.
            {before ? "" : ` ${pack.lockedBy?.name} is not saved here, so that has to wait until you are connected.`}
          </p>
          {before && (
            <OfflineLink className="primary-action" href={addressOf({ kind: "topic", subject: before.subject.slug, topic: before.topic.slug })}>
              Go to {before.topic.name}
            </OfflineLink>
          )}
        </div>
      </div>
    </section>
  );
}
