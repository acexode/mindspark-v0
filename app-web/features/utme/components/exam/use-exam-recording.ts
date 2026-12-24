"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";

export type SaveAction = (id: string, answers: Record<string, string>, flagged: string[]) => Promise<{ ok: boolean; ended?: boolean }>;
export type ViewAction = (id: string, questionId: string) => Promise<{ ok: boolean }>;

export type SaveState = "saved" | "saving" | "offline";

interface Options {
  id: string;
  questionId: string;
  answers: Record<string, string>;
  flagged: Set<string>;
  save: SaveAction;
  view?: ViewAction;
  /** The server says this paper is over (handed in from another tab, or closed early). */
  onEnded?: () => void;
}

/**
 * Everything the exam screen sends the server while the paper is open: answers and flags (autosaved shortly after a
 * change, with a 20-second backstop) and a "question shown" ping each time a different question comes on screen,
 * for the exam coach. No time is ever sent; the server stamps each event with its own clock.
 *
 * Returns the save state for the status line, and `dirty`, which the screen sets whenever the student changes
 * something.
 */
export function useExamRecording({ id, questionId, answers, flagged, save: saveAction, view, onEnded }: Options): { saveState: SaveState; dirty: MutableRefObject<boolean> } {
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const dirty = useRef(false);
  const lastSent = useRef(0);
  const latest = useRef({ answers, flagged });
  latest.current = { answers, flagged };
  const ended = useRef(onEnded);
  ended.current = onEnded;

  const save = useCallback(async () => {
    if (!dirty.current) return;
    dirty.current = false;
    setSaveState("saving");
    const sent = ++lastSent.current;
    const { answers: a, flagged: f } = latest.current;
    const result = await saveAction(id, a, [...f]).catch((): { ok: boolean; ended?: boolean } => ({ ok: false }));
    if (result.ended) {
      ended.current?.();
      return;
    }
    // A later save is on its way and carries everything this one did, so what it says is what counts.
    if (sent !== lastSent.current) return;
    if (!result.ok) dirty.current = true;
    // Something answered while this was on its way isn't on the server yet.
    setSaveState(!result.ok ? "offline" : dirty.current ? "saving" : "saved");
  }, [id, saveAction]);
  useEffect(() => {
    // "Saved" is only ever said of what the server has.
    if (dirty.current) setSaveState("saving");
    const t = window.setTimeout(save, 1200);
    return () => window.clearTimeout(t);
  }, [answers, flagged, save]);
  useEffect(() => {
    const t = window.setInterval(save, 20_000);
    return () => window.clearInterval(t);
  }, [save]);

  // A phone locking or a switch to another app may be the last this page hears, so what is pending goes at once.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void save();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [save]);

  // The coach's trail. Failures are ignored; the time simply counts towards the previous question.
  useEffect(() => {
    view?.(id, questionId).catch(() => undefined);
  }, [id, questionId, view]);

  return { saveState, dirty };
}
