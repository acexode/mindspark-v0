import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import type { LinkLike } from "@/components/ui/link-like";
import type { RevisionCard } from "@/lib/content/revision-schema";
import { splitIntoColumns } from "@/lib/domain/revision/columns";
import { revisionPointCount } from "@/lib/domain/revision/count";
import { lastPageBreak } from "@/lib/domain/revision/pages";
import { PrintButton } from "./print-button";
import { RevisionSectionView } from "./revision-section";

export interface RevisionSource {
  name: string;
  href: string;
}

interface RevisionSheetProps {
  card: RevisionCard;
  subjectName: string;
  topicHref: string;
  sources: RevisionSource[];
  /** What a link is drawn with; the offline app has its own. */
  link?: LinkLike;
}

/** A topic on one screen: the sections flow into columns, and the same markup prints as an A4 sheet. */
export function RevisionSheet({ card, subjectName, topicHref, sources, link: A = Link }: RevisionSheetProps) {
  const itemCount = revisionPointCount(card);
  const minutes = Math.max(3, Math.round(itemCount / 6));
  const numbered = card.sections.map((section, index) => ({ ...section, number: index + 1 }));
  const topOfColumn = lastPageBreak(card.sections);
  const columns = splitIntoColumns(numbered);

  return (
    <article className="rev-sheet">
      <header className="rev-head">
        <div className="rev-head__text">
          <p className="rev-head__eyebrow">
            <span>Revision card</span>
            <span aria-hidden>·</span>
            <span>{subjectName}</span>
          </p>
          <h1>{card.title}</h1>
          <p className="rev-head__summary">{card.summary}</p>
          <p className="rev-head__meta">
            {itemCount} points from {sources.length} {sources.length === 1 ? "lesson" : "lessons"} · about {minutes} min to read
          </p>
        </div>
        <div className="rev-head__actions">
          <A className="btn btn--ghost" href={topicHref}>
            <ArrowLeft size={18} aria-hidden /> Topic
          </A>
          <PrintButton />
        </div>
      </header>

      <div className="rev-body">
        <div className="rev-grid">
          {columns.map((column, c) => (
            <div key={c} className="rev-col">
              {column.map(({ number, ...section }) => (
                <RevisionSectionView key={number} section={section} number={number} topOfColumn={number - 1 === topOfColumn} />
              ))}
            </div>
          ))}
        </div>

        <footer className="rev-foot">
          <p className="rev-foot__label">Written from these lessons</p>
          <ul className="rev-foot__sources">
            {sources.map((source) => (
              <li key={source.href}>
                <A href={source.href}>{source.name}</A>
              </li>
            ))}
          </ul>
          <p className="rev-foot__note">
            A summary of Mindspark&apos;s lessons, made for quick revision. Open a lesson when you need the full explanation.
          </p>
        </footer>
      </div>
    </article>
  );
}
