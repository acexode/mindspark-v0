"use client";

import { useId, useState } from "react";
import { CaretDown } from "@phosphor-icons/react";
import type { NoticeCard, NoticeCards } from "@/lib/server/notices/read";
import { markNoticeOpen } from "../server/notice-actions";

interface Props {
  notices: NoticeCards;
  title?: string;
  /** Older ones too, behind a button. Off where only what is current belongs. */
  withEarlier?: boolean;
}

/** What the school has told this person, newest first. Opening one is what stops it being new. */
export function NoticeBoard({ notices, title = "From school", withEarlier = true }: Props) {
  const id = useId();
  const [all, setAll] = useState(false);
  const earlier = withEarlier ? notices.earlier : [];
  if (notices.now.length + earlier.length === 0) return null;
  const several = new Set([...notices.now, ...earlier].map((n) => n.schoolId)).size > 1;
  return (
    <section className="ntc" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {notices.now.length > 0 && <Cards cards={notices.now} several={several} />}
      {earlier.length > 0 && !all && (
        <button type="button" className="ntc-more" onClick={() => setAll(true)}>
          {notices.now.length > 0 ? `Earlier notices (${earlier.length})` : `Nothing new. See ${earlier.length === 1 ? "the last notice" : `${earlier.length} earlier notices`}`}
        </button>
      )}
      {all && <Cards cards={earlier} several={several} />}
    </section>
  );
}

function Cards({ cards, several }: { cards: NoticeCard[]; several: boolean }) {
  const [opened, setOpened] = useState<string[]>([]);
  const open = (n: NoticeCard) => {
    if (!n.isNew || opened.includes(n.id)) return;
    setOpened((ids) => [...ids, n.id]);
    // It only stays marked as new if this doesn't arrive, so there is nothing to tell the reader.
    markNoticeOpen(n.schoolId, n.id).catch(() => undefined);
  };
  return (
    <ul className="ntc-list">
      {cards.map((n) => (
        <li key={n.id}>
          <details onToggle={(e) => e.currentTarget.open && open(n)}>
            <summary>
              <span className="ntc-title">{n.title}</span>
              {n.isNew && !opened.includes(n.id) && <span className="ntc-new">New</span>}
              <span className="ntc-when">{several ? `${n.school}, ${n.when}` : n.when}</span>
              <CaretDown size={16} weight="bold" aria-hidden />
            </summary>
            <NoticeBody body={n.body} by={n.by} school={n.school} />
          </details>
        </li>
      ))}
    </ul>
  );
}

/** Text only: React writes it as letters, the style keeps its lines, and nothing in it can be pressed. */
export function NoticeBody({ body, by, school }: Pick<NoticeCard, "body" | "by" | "school">) {
  return (
    <div className="ntc-body">
      <p>{body}</p>
      <footer>
        {by}, {school}
      </footer>
    </div>
  );
}
