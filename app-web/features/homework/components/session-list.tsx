"use client";

import Link from "next/link";
import type { Route } from "next";
import { useState, useTransition } from "react";
import { Camera, FileText, Keyboard, Trash } from "@phosphor-icons/react";
import type { HomeworkSource } from "@/lib/domain/homework/types";
import { deleteHomeworkSession } from "../server/actions";

export interface SessionSummary {
  id: string;
  title: string;
  createdAt: string;
  source: HomeworkSource;
  stage: "confirm" | "working";
  count: number;
  helped: number;
}

const ICON = { typed: Keyboard, photo: Camera, pdf: FileText, docx: FileText, txt: FileText, md: FileText } as const;

function when(iso: string): string {
  const date = new Date(iso);
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days < 1) return "Today";
  if (days < 2) return "Yesterday";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** The last 20 homework sessions, newest first. Deleting one removes it for good (the student is asked first). */
export function SessionList({ sessions }: { sessions: SessionSummary[] }) {
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const shown = sessions.filter((s) => !gone.has(s.id));
  if (shown.length === 0) return null;

  function remove(session: SessionSummary) {
    startTransition(async () => {
      const { ok } = await deleteHomeworkSession(session.id);
      if (ok) setGone((prev) => new Set(prev).add(session.id));
      setAsking(null);
    });
  }

  return (
    <section className="hw-recent" aria-labelledby="hw-recent-title">
      <div className="hw-recent__head">
        <h2 id="hw-recent-title">Your homework</h2>
        <span className="hw-recent__count">The last 20 are kept</span>
      </div>
      <ul className="hw-recent__list">
        {shown.map((s) => {
          const Icon = ICON[s.source] ?? FileText;
          return (
            <li key={s.id} className="hw-recent__item">
              <span className="hw-recent__icon" aria-hidden>
                <Icon size={20} weight="duotone" />
              </span>
              <Link href={`/homework/${s.id}` as Route} className="hw-recent__link">
                <strong>{s.title}</strong>
                <span>
                  {when(s.createdAt)} · {s.count} question{s.count === 1 ? "" : "s"} ·{" "}
                  {s.stage === "confirm" ? "Waiting for you to check the questions" : s.helped > 0 ? `Worked on ${s.helped} of ${s.count}` : "Not started"}
                </span>
              </Link>
              {asking === s.id ? (
                <span className="hw-recent__confirm" role="group" aria-label={`Delete ${s.title}?`}>
                  <span>Delete for good?</span>
                  <button type="button" className="btn btn--danger btn--sm" onClick={() => remove(s)} disabled={pending}>
                    Delete
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAsking(null)} autoFocus>
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" className="btn btn--ghost btn--icon btn--sm" onClick={() => setAsking(s.id)} aria-label={`Delete ${s.title}`}>
                  <Trash size={18} aria-hidden />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
