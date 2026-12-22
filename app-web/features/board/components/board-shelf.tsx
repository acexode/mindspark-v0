"use client";

import Link from "next/link";
import type { Route } from "next";
import { useState, useTransition } from "react";
import { Trash } from "@phosphor-icons/react";
import type { CurveReading } from "@/lib/domain/board/graphs/read";
import type { BoardDoc } from "@/lib/domain/board/types";
import { removeBoard } from "../server/board-actions";
import { BoardThumb } from "./board-thumb";

export interface ShelfBoard {
  id: string;
  title: string;
  /** "Today", "3 December". */
  when: string;
  doc: BoardDoc;
  readings: Record<string, CurveReading>;
}

/** The student's boards as sheets on a shelf, newest first. Removing one asks once more, in place. */
export function BoardShelf({ boards }: { boards: ShelfBoard[] }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <ul className="bd-shelf">
      {boards.map((b) => (
        <li key={b.id} className="bd-sheet-card">
          <Link href={`/board/${b.id}` as Route} className="bd-sheet-card__link">
            <BoardThumb doc={b.doc} readings={b.readings} />
            <span className="bd-sheet-card__name">{b.title}</span>
            <span className="bd-sheet-card__when">{b.when}</span>
          </Link>
          {asking === b.id ? (
            <span className="bd-sheet-card__ask" role="group" aria-label={`Delete ${b.title} for good?`}>
              Delete for good?
              <button type="button" className="btn btn--danger btn--sm" disabled={pending} onClick={() => start(() => removeBoard(b.id))}>
                {pending ? "Deleting…" : "Delete"}
              </button>
              <button type="button" className="btn btn--ghost btn--sm" autoFocus onClick={() => setAsking(null)}>
                Keep
              </button>
            </span>
          ) : (
            <button type="button" className="bd-sheet-card__bin" aria-label={`Delete ${b.title}`} onClick={() => setAsking(b.id)}>
              <Trash size={17} aria-hidden />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
