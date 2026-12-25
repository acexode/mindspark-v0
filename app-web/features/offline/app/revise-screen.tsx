"use client";

import { RevisionSheet } from "@/features/revision/components/revision-sheet";
import { addressOf } from "@/lib/domain/offline/address";
import type { OfflinePack } from "@/lib/domain/offline/types";
import type { RevisionCard } from "@/lib/content/revision-schema";
import { citedSubtopicIds } from "@/lib/domain/revision/count";
import { OfflineLink, useScreen } from "./navigation";

export function ReviseScreen({ pack, card }: { pack: OfflinePack; card: RevisionCard }) {
  const start = useScreen<HTMLDivElement>(`${card.title} revision card`);
  const at = { subject: pack.subject.slug, topic: pack.topic.slug };
  const cited = new Set(citedSubtopicIds(card));
  const sources = pack.lessons
    .filter((entry) => entry.lesson && cited.has(entry.subtopicId))
    .map((entry) => ({ name: entry.name, href: addressOf({ kind: "lesson", ...at, lesson: entry.slug }) }));

  return (
    <div ref={start} tabIndex={-1} role="region" aria-label={`${card.title} revision card`} className="page rev-page" style={{ ["--accent" as string]: pack.subject.accentColor }}>
      <RevisionSheet card={card} subjectName={pack.subject.name} topicHref={addressOf({ kind: "topic", ...at })} sources={sources} link={OfflineLink} />
    </div>
  );
}
