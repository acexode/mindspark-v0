import { useCallback, useEffect, useRef, useState } from "react";
import type { BoardDoc, BoardLink } from "@/lib/domain/board/types";
import type { BoardStore } from "../engine/board";

export type SaveState = "saved" | "saving" | "waiting" | "offline" | "too-big" | "stale";

/** Quiet for this long and the drawing is saved. */
const PAUSE = 900;
/** The most a browser will send as a page closes. */
const LAST_WORDS = 60_000;

interface Target {
  id: string;
  rev: number;
  link?: BoardLink;
}

/**
 * Keeps a board saved. One save at a time, each from the revision before it; a failed one is tried again while the
 * page is open, and the last change is sent as the page closes.
 */
export function useAutosave(board: BoardStore, target: Target, title: string) {
  const [state, setState] = useState<SaveState>("saved");
  const work = useRef({ rev: target.rev, savedDoc: board.state.doc as BoardDoc, savedTitle: title, busy: false, stopped: false, timer: 0 as unknown as ReturnType<typeof setTimeout> });
  const latestTitle = useRef(title);
  latestTitle.current = title;

  const save = useCallback(
    async (closing = false) => {
      const w = work.current;
      const { doc } = board.state;
      if (w.busy || w.stopped || (doc === w.savedDoc && latestTitle.current === w.savedTitle)) return;
      const sentTitle = latestTitle.current;
      const body = JSON.stringify({ doc, rev: w.rev, title: sentTitle, link: target.link });
      w.busy = true;
      setState("saving");
      try {
        const response = await fetch(`/api/v1/boards/${target.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body, keepalive: closing && body.length < LAST_WORDS });
        const reply = (await response.json().catch(() => null)) as { ok: boolean; rev?: number; reason?: string } | null;
        if (reply?.ok && reply.rev) {
          w.rev = reply.rev;
          w.savedDoc = doc;
          w.savedTitle = sentTitle;
          setState(board.state.doc === doc ? "saved" : "waiting");
        } else if (reply?.reason === "stale" || reply?.reason === "missing") {
          w.stopped = true;
          setState("stale");
        } else setState(reply?.reason === "too-big" || reply?.reason === "invalid" ? "too-big" : "offline");
      } catch {
        setState("offline");
      } finally {
        w.busy = false;
        if (!w.stopped && !closing && (board.state.doc !== w.savedDoc || latestTitle.current !== w.savedTitle)) {
          clearTimeout(w.timer);
          w.timer = setTimeout(() => void save(), 4_000);
        }
      }
    },
    [board, target.id, target.link],
  );

  const soon = useCallback(() => {
    const w = work.current;
    if (w.stopped || (board.state.doc === w.savedDoc && latestTitle.current === w.savedTitle)) return;
    clearTimeout(w.timer);
    w.timer = setTimeout(() => void save(), PAUSE);
    if (!w.busy) setState((s) => (s === "saved" ? "waiting" : s));
  }, [board, save]);

  useEffect(() => {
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
      void save(true);
    };
  }, [board, save, soon]);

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
