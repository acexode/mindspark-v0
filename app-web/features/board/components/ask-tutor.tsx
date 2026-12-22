"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChatCircleDots, X } from "@phosphor-icons/react";
import { LimitNotice } from "@/components/ui/limit-notice";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { MAX_ASK, NOTE_WORDS, notePlace, type DrawingNote } from "@/lib/domain/board/notes";
import { isEmptyDoc } from "@/lib/domain/board/types";
import type { Box } from "@/lib/domain/board/view";
import type { NotesReadiness } from "@/lib/server/board/notes";
import type { BoardStore } from "../engine/board";
import { pictureForNotes } from "../engine/picture-for-notes";
import { useBoard } from "./use-board";

export interface PlacedNotes {
  notes: DrawingNote[];
  box: Box;
}

interface Props {
  board: BoardStore;
  boardId: string;
  readiness: NotesReadiness;
  /** The sketch belongs to a question, which goes with it. */
  withQuestion: boolean;
  placed: PlacedNotes | null;
  open: number | null;
  onNotes(notes: PlacedNotes | null): void;
  onOpen(index: number | null): void;
}

/** Asking the tutor to look: what will be sent is said before it goes, and nothing goes until the button is pressed. */
export function AskTutor({ board, boardId, readiness, withQuestion, placed, open, onNotes, onOpen }: Props) {
  const empty = useBoard(board, (s) => isEmptyDoc(s.doc));
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [limited, setLimited] = useState<LimitKind | null>(readiness.ready || readiness.reason !== "limited" ? null : readiness.kind);

  const send = async () => {
    setBusy(true);
    setProblem(null);
    onNotes(null);
    try {
      const picture = await pictureForNotes(board);
      if (!picture) throw new Error("empty");
      const form = new FormData();
      form.set("picture", new File([picture.blob], "drawing.jpg", { type: "image/jpeg" }));
      form.set("objects", picture.objects);
      if (ask.trim()) form.set("ask", ask.trim());
      const response = await fetch(`/api/v1/boards/${boardId}/notes`, { method: "POST", body: form });
      const reply = (await response.json()) as { notes?: DrawingNote[]; error?: string; limited?: LimitKind };
      if (reply.notes) onNotes({ notes: reply.notes, box: picture.box });
      else if (reply.limited) setLimited(reply.limited);
      else setProblem(reply.error ?? "The tutor couldn't look at it just now. Try again in a moment.");
    } catch {
      setProblem("The tutor couldn't be reached. Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  if (limited) return (<><LimitNotice kind={limited} surface="board" /><TalkInstead /></>);
  if (!readiness.ready)
    return (
      <div className="bd-ask">
        <p>To look at a drawing, the tutor needs the internet and an online model. There isn&apos;t one right now. Everything else on the board works without it.</p>
        <TalkInstead />
      </div>
    );
  return (
    <div className="bd-ask">
      <label className="field">
        <span className="field__label">What should the tutor look at?</span>
        <textarea rows={2} maxLength={MAX_ASK} value={ask} placeholder="Is my circuit right? (you can leave this empty)" onChange={(e) => setAsk(e.target.value)} />
      </label>
      <p className="bd-ask__sent">Pressing the button sends a picture of this board{withQuestion ? ", the question it belongs to" : ""} and your words to the online tutor. Your name is not sent, and the picture is not kept.</p>
      <button type="button" className="btn btn--primary btn--block" disabled={busy || empty} onClick={() => void send()}>
        {busy ? "Looking at your drawing…" : placed ? "Look again" : "Ask about my drawing"}
      </button>
      {empty && <p className="bd-ask__sent">Draw something first.</p>}
      {problem && <p className="bd-form__problem" role="alert">{problem}</p>}
      {placed && !busy && (
        <>
          <ol className="bd-notes" aria-label="The tutor's notes">
            {placed.notes.map((n, i) => (
              <li key={i} data-kind={n.kind} data-on={open === i || undefined}>
                <button type="button" onClick={() => onOpen(open === i ? null : i)} aria-pressed={open === i}>
                  <span className="bd-notes__kind">{NOTE_WORDS[n.kind]}</span>
                  {n.text}
                </button>
              </li>
            ))}
          </ol>
          <p className="bd-ask__sent">Written by AI from the picture, so it can be wrong. Check it against your lesson.</p>
        </>
      )}
    </div>
  );
}

function TalkInstead() {
  return (
    <Link className="btn btn--secondary btn--sm" href="/tutor">
      <ChatCircleDots size={18} aria-hidden /> Describe it to the tutor instead
    </Link>
  );
}

/** The notes on the sheet: a numbered pin where each belongs, and its words beside it when opened. */
export function NotePins({ board, placed, open, onOpen }: { board: BoardStore; placed: PlacedNotes; open: number | null; onOpen(index: number | null): void }) {
  const view = useBoard(board, (s) => s.view);
  const size = useBoard(board, (s) => s.size);
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open !== null) card.current?.focus();
  }, [open]);
  const used = new Map<string, number>();
  return (
    <div className="bd-pins">
      {placed.notes.map((n, i) => {
        const p = notePlace(n, placed.box);
        if (!p) return null;
        const stack = used.get(n.target) ?? 0;
        used.set(n.target, stack + 1);
        const x = size.w / 2 + (p.x - view.cx) * view.scale + stack * 34;
        const y = size.h / 2 - (p.y - view.cy) * view.scale;
        return (
          <div key={i} className="bd-pin" data-kind={n.kind} data-side={x > size.w - 280 ? "left" : "right"} style={{ transform: `translate(${x}px, ${y}px)` }}>
            <button type="button" aria-label={`Note ${i + 1}: ${NOTE_WORDS[n.kind]}`} aria-expanded={open === i} onClick={() => onOpen(open === i ? null : i)}>
              {i + 1}
            </button>
            {open === i && (
              <div ref={card} tabIndex={-1} className="bd-pin__card">
                <strong>{NOTE_WORDS[n.kind]}</strong>
                <p>{n.text}</p>
                <button type="button" className="bd-pin__close" aria-label="Close this note" onClick={() => onOpen(null)}>
                  <X size={14} aria-hidden />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
