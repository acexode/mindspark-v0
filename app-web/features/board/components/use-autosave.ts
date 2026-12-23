import { useCallback, useEffect, useRef, useState } from "react";
import type { BoardDoc, BoardLink } from "@/lib/domain/board/types";
import type { BoardStore } from "../engine/board";
import { noteDrawn, putAway, takenBack } from "./put-away";

export type SaveState = "saved" | "saving" | "waiting" | "offline" | "too-big" | "stale";

/** Quiet for this long and the drawing is saved. */
const PAUSE = 900;
/** The most a browser will send as a page closes. */
const LAST_WORDS = 60_000;

interface Target {
  id: string;
  rev: number;
  link?: BoardLink;
  /** The drawing it opens with never reached the server, so save it straight away. */
  unsaved?: boolean;
}

/**
 * Keeps a board saved. One save at a time, each from the revision before it; a failed one is tried again while the
 * page is open, and the last change is sent as the page closes. A sketch that is put away keeps trying until it is
 * saved or opened again (put-away.ts).
 */
export function useAutosave(board: BoardStore, target: Target, title: string) {
  const [state, setState] = useState<SaveState>("saved");
  const work = useRef({ rev: target.rev, savedDoc: (target.unsaved ? null : board.state.doc) as BoardDoc | null, savedTitle: title, flight: null as Promise<void> | null, stopped: false, timer: 0 as unknown as ReturnType<typeof setTimeout> });
  const latestTitle = useRef(title);
  latestTitle.current = title;

  const send = useCallback(
    async (closing: boolean) => {
      const w = work.current;
      const { doc } = board.state;
      const sentTitle = latestTitle.current;
      const body = JSON.stringify({ doc, rev: w.rev, title: sentTitle, link: target.link });
      setState("saving");
      try {
        const response = await fetch(`/api/v1/boards/${target.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body, keepalive: closing && body.length < LAST_WORDS });
        const reply = (await response.json().catch(() => null)) as { ok: boolean; rev?: number; reason?: string } | null;
        if (reply?.ok && reply.rev) {
          w.rev = reply.rev;
          w.savedDoc = doc;
          w.savedTitle = sentTitle;
          if (target.link) noteDrawn(target.link);
          setState(board.state.doc === doc ? "saved" : "waiting");
        } else if (reply?.reason === "stale" || reply?.reason === "missing") {
          w.stopped = true;
          setState("stale");
        } else setState(reply?.reason === "too-big" || reply?.reason === "invalid" ? "too-big" : "offline");
      } catch {
        setState("offline");
      }
    },
    [board, target.id, target.link],
  );

  const save = useCallback(
    async (closing = false) => {
      const w = work.current;
      const settled = () => board.state.doc === w.savedDoc && latestTitle.current === w.savedTitle;
      if (w.flight || w.stopped || settled()) return;
      w.flight = send(closing);
      await w.flight;
      w.flight = null;
      if (w.stopped || settled()) return;
      clearTimeout(w.timer);
      w.timer = setTimeout(() => void save(), 4_000);
    },
    [board, send],
  );

  const soon = useCallback(() => {
    const w = work.current;
    if (w.stopped || (board.state.doc === w.savedDoc && latestTitle.current === w.savedTitle)) return;
    clearTimeout(w.timer);
    w.timer = setTimeout(() => void save(), PAUSE);
    if (!w.flight) setState((s) => (s === "saved" ? "waiting" : s));
  }, [board, save]);

  useEffect(() => {
    if (target.link) takenBack(target.link);
    let doc = board.state.doc;
    const unsubscribe = board.subscribe(() => {
      if (board.state.doc === doc) return;
      doc = board.state.doc;
      soon();
    });
    const leaving = () => document.visibilityState === "hidden" && void save(true);
    document.addEventListener("visibilitychange", leaving);
    const w = work.current;
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", leaving);
      clearTimeout(w.timer);
      const last = (async () => {
        // A save already on its way may have left before the newest strokes.
        await w.flight;
        await save(true);
      })();
      if (!target.link || (!w.flight && board.state.doc === w.savedDoc)) return;
      putAway(target.link, async () => {
        await last;
        clearTimeout(w.timer);
        await w.flight;
        if (w.stopped || board.state.doc === w.savedDoc) return null;
        w.stopped = true;
        return { id: target.id, doc: board.state.doc, rev: w.rev };
      });
    };
  }, [board, save, soon, target]);

  useEffect(soon, [title, soon]);
  return state;
}

export const SAVE_WORDS: Record<SaveState, string> = {
  saved: "Saved",
  waiting: "Saving…",
  saving: "Saving…",
  offline: "Not saved yet. Trying again…",
  "too-big": "This board is too full to save. Rub something out, or start another.",
  stale: "This board was changed somewhere else. Reload to see it.",
};
