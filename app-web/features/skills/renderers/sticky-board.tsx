"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CaretLeft, CaretRight, ListBullets, SquaresFour, TextAa, X } from "@phosphor-icons/react";
import { Segmented } from "./segmented";
import { useStoredChoice } from "./use-stored-choice";

export interface BoardNote {
  id: string;
  tagLabel: string | null;
  warning: boolean;
  colour: number;
  tilt: number;
  content: ReactNode;
  back: ReactNode | null;
}

const VIEWS = ["board", "list"] as const;
const FONTS = ["hand", "clear"] as const;

/**
 * A board of sticky notes. Each note is a button; it opens large in a dialog
 * where the arrow keys move between notes. "List" shows the same notes as a
 * plain numbered list: the text-only view, and easier on a small phone.
 */
export function StickyBoard({ title, notes }: { title: string; notes: BoardNote[] }) {
  const [view, setView] = useStoredChoice("ms.skills.sticky-view", VIEWS, "board");
  const [font, setFont] = useStoredChoice("ms.skills.font", FONTS, "hand");
  const [open, setOpen] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  function show(index: number) {
    setOpen(index);
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }

  function step(delta: number) {
    setOpen((current) => (current === null ? current : (current + delta + notes.length) % notes.length));
  }

  function onDialogKey(event: KeyboardEvent) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    }
  }

  const current = open === null ? null : notes[open];

  return (
    <div className="sn-frame" data-view={view} data-font={font}>
      <div className="sk-toolbar no-print">
        <Segmented
          label="Layout"
          value={view}
          onChange={setView}
          options={[
            { value: "board", label: "Board", icon: <SquaresFour size={16} aria-hidden /> },
            { value: "list", label: "List", icon: <ListBullets size={16} aria-hidden /> },
          ]}
        />
        <button type="button" className="sk-switch" role="switch" aria-checked={font === "clear"} onClick={() => setFont(font === "clear" ? "hand" : "clear")}>
          <TextAa size={18} aria-hidden />
          <span>Clear font</span>
          <span className="sk-switch__track" aria-hidden>
            <span className="sk-switch__thumb" />
          </span>
        </button>
        <p className="sk-toolbar__hint">{view === "board" ? "Tap a note to enlarge it." : `${notes.length} notes`}</p>
      </div>

      <section className="sn-board" aria-label={`Sticky notes: ${title}`}>
        <ol className="sn-grid">
          {notes.map((note, index) => (
            <li key={note.id} className="sn-cell">
              {view === "board" ? (
                <button
                  type="button"
                  className="sn-note"
                  data-colour={note.colour}
                  data-warning={note.warning || undefined}
                  style={{ ["--tilt" as string]: `${note.tilt}deg` }}
                  onClick={() => show(index)}
                  aria-haspopup="dialog"
                >
                  <NoteFace note={note} />
                </button>
              ) : (
                <div className="sn-line" data-colour={note.colour}>
                  <NoteFace note={note} />
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>

      <dialog ref={dialogRef} className="sn-dialog" aria-label="Sticky note" onClose={() => setOpen(null)}
        onKeyDown={onDialogKey}
        // A click on the backdrop (the dialog element itself, outside the note) closes it.
        onClick={(event) => event.target === event.currentTarget && dialogRef.current?.close()}
      >
        {current && open !== null && (
          <div className="sn-dialog__inner">
            <div className="sn-note sn-note--large" data-colour={current.colour} data-warning={current.warning || undefined}>
              <NoteFace note={current} />
              {current.back && <div className="sn-note__back">{current.back}</div>}
            </div>
            <div className="sn-dialog__bar">
              <button type="button" className="btn btn--secondary btn--icon" onClick={() => step(-1)} aria-label="Previous note">
                <CaretLeft size={20} aria-hidden />
              </button>
              <span className="sn-dialog__count" aria-live="polite">
                {open + 1} of {notes.length}
              </span>
              <button type="button" className="btn btn--secondary btn--icon" onClick={() => step(1)} aria-label="Next note">
                <CaretRight size={20} aria-hidden />
              </button>
              <form method="dialog" className="sn-dialog__close">
                <button type="submit" className="btn btn--ghost btn--icon" aria-label="Close">
                  <X size={20} aria-hidden />
                </button>
              </form>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

function NoteFace({ note }: { note: BoardNote }) {
  return (
    <>
      {note.tagLabel && <span className="sn-note__tag">{note.tagLabel}</span>}
      <span className="sn-note__text">{note.content}</span>
    </>
  );
}
