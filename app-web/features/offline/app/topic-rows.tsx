"use client";

import { CaretRight, LockSimple } from "@phosphor-icons/react";
import { contentsLine } from "@/lib/domain/offline/wording";
import type { SavedSubject } from "../by-subject";
import { OfflineLink } from "./navigation";

/** One subject's saved topics, each a way in. */
export function TopicRows({ group, heading = true }: { group: SavedSubject; heading?: boolean }) {
  const { subject, topics } = group;
  return (
    <section className="ofl-group" style={{ ["--accent" as string]: subject.accentColor }} aria-label={subject.name}>
      {heading && (
        <header>
          <h2>{subject.name}</h2>
        </header>
      )}
      <ul>
        {topics.map(({ id, topic, lockedBy, lessons, questions }) => (
          <li key={id} className="ofl-row">
            <OfflineLink className="ofl-row__main" href={`/library/${subject.slug}/${topic.slug}`}>
              <strong>{topic.name}</strong>
              <small>
                {lockedBy ? (
                  <span className="ofl-row__lock">
                    <LockSimple size={13} weight="bold" aria-hidden /> Opens after {lockedBy.name}
                  </span>
                ) : (
                  contentsLine({ lessons, questions })
                )}
              </small>
              <CaretRight size={18} className="ofl-row__go" aria-hidden />
            </OfflineLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
