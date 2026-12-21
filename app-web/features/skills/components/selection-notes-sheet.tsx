"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useRef, useState } from "react";
import { CloudSlash, Key, Note, X } from "@phosphor-icons/react";
import { CardGrid } from "@/features/skills/renderers/card-grid";
import { SelectionQuote } from "@/features/skills/renderers/dialogue";
import type { SelectionInput } from "@/lib/domain/skills/selection";
import { limitMessage } from "@/lib/domain/ai-usage/wording";
import { makeSelectionNotes, type SelectionNotesResult } from "../server/selection-actions";

/** Sticky notes from a highlighted passage, in a sheet over the lesson. */
export function SelectionNotesSheet({
  subtopicId,
  selection,
  lessonNotesHref,
  onClose,
}: {
  subtopicId: string;
  selection: SelectionInput;
  lessonNotesHref?: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState<SelectionNotesResult | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    let live = true;
    makeSelectionNotes({ subtopicId, selection })
      .then((value) => live && setResult(value))
      .catch(() => live && setResult({ status: "unavailable", reason: "no-model" }));
    return () => {
      live = false;
      opener?.focus();
    };
  }, [subtopicId, selection]);

  return (
    <dialog
      ref={dialogRef}
      className="sel-notes"
      aria-labelledby="sel-notes-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current?.close();
      }}
    >
      <header className="sel-notes__head">
        <span className="sel-notes__icon" aria-hidden>
          <Note size={20} weight="duotone" />
        </span>
        <div>
          <p className="eyebrow">Sticky notes</p>
          <h2 id="sel-notes-title" tabIndex={-1} autoFocus>From the part you highlighted</h2>
        </div>
        <button type="button" className="sel-notes__close" onClick={() => dialogRef.current?.close()} aria-label="Close">
          <X size={18} aria-hidden />
        </button>
      </header>
      <SelectionQuote quote={selection.text} />

      <div className="sel-notes__body" aria-live="polite" aria-busy={!result}>
        {!result && <NotesLoading />}
        {result?.status === "ready" && (
          <>
            <CardGrid set={result.set} />
            <p className="sel-notes__provenance">
              {result.source === "prepared"
                ? "From this lesson's sticky notes, which a person has read through."
                : "Written by the tutor's model from your highlight, and each note checked against the lesson text. Not yet checked by a teacher."}
            </p>
          </>
        )}
        {result && result.status !== "ready" && <NotesUnavailable result={result} lessonNotesHref={lessonNotesHref} />}
      </div>
    </dialog>
  );
}

function NotesLoading() {
  return (
    <div className="sel-notes__loading" role="status">
      <div className="sel-notes__ghosts" aria-hidden>
        {[1, 3, 2].map((colour) => (
          <span key={colour} className="sel-notes__ghost" data-colour={colour} />
        ))}
      </div>
      <p>Writing notes from the passage you highlighted…</p>
    </div>
  );
}

function NotesUnavailable({ result, lessonNotesHref }: { result: Exclude<SelectionNotesResult, { status: "ready" }>; lessonNotesHref?: string }) {
  const noModel = result.status === "unavailable" && result.reason === "no-model";
  const limit = result.status === "unavailable" && result.reason === "limited" ? limitMessage(result.kind, "notes") : null;
  return (
    <div className="dlg-offline is-sheet">
      <span className="dlg-offline__art" aria-hidden>
        <CloudSlash size={26} weight="duotone" />
      </span>
      <div className="dlg-offline__body">
        <p className="dlg-offline__title">{limit ? limit.title : noModel ? "Notes from a highlight need the tutor's model" : "These notes didn't hold up"}</p>
        <p className="dlg-offline__text">
          {limit
            ? limit.body
            : noModel
            ? "No model is reachable right now: the local tutor isn't running on this laptop and no online key is saved."
            : result.status === "invalid"
              ? "That highlight couldn't be matched to this lesson. Try highlighting a sentence or two of the lesson text."
              : "The notes written for this passage didn't match what the lesson says, so they aren't shown. Try a slightly longer highlight."}
          {lessonNotesHref && !limit ? " This lesson's own sticky notes work offline." : ""}
        </p>
        <div className="dlg-offline__actions">
          {lessonNotesHref && (
            <Link className="btn btn--secondary btn--sm" href={lessonNotesHref as Route}>
              <Note size={16} aria-hidden /> Open this lesson&apos;s notes
            </Link>
          )}
          {noModel && (
            <Link className="btn btn--ghost btn--sm" href="/profile#tutor-key">
              <Key size={16} aria-hidden /> Add an online key
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
