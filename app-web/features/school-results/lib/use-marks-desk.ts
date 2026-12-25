"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Line } from "@/lib/domain/school-results/entry";
import type { Marks, ResultPart } from "@/lib/domain/school-results/types";
import { sendMarks } from "../server/results-actions";
import { keptKey, readKept, writeKept } from "./kept";
import { MarksDesk, type DeskState } from "./marks-desk";
import { useLeaving } from "./use-leaving";

interface Options {
  sheetId: string;
  subjectKey: string;
  staffId: string;
  parts: ResultPart[];
  lines: Line[];
  marks: Record<string, Marks>;
}

const NOTHING: DeskState = { saved: {}, typed: {}, clashes: [], gone: [] };
const IDLE = { status: "idle", pending: 0, message: null } as const;
const none = () => () => undefined;

/** The desk for one subject. Null for the first moment in the browser, before what this computer kept has been read. */
export function useMarksDesk({ sheetId, subjectKey, staffId, parts, lines, marks }: Options) {
  const [desk, setDesk] = useState<MarksDesk | null>(null);
  useEffect(() => {
    const key = keptKey(staffId, sheetId, subjectKey);
    const made = new MarksDesk({ parts, students: lines.map((l) => l.id), saved: marks, kept: readKept(key), send: (cells) => sendMarks(sheetId, subjectKey, cells), keep: (kept) => writeKept(key, kept) });
    setDesk(made);
    let last = Date.now();
    const back = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 15_000) return;
      last = Date.now();
      void made.refresh();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      made.outbox.close();
    };
    // Made once for the page: fresh props after an autosave must not throw away what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetId, subjectKey, staffId]);
  const state = useSyncExternalStore(desk?.subscribe ?? none, desk?.get ?? (() => NOTHING), () => NOTHING);
  const outbox = useSyncExternalStore(desk?.outbox.subscribe ?? none, desk?.outbox.state ?? (() => IDLE), () => IDLE);
  useLeaving(desk?.outbox ?? null, outbox.pending > 0 || state.clashes.length > 0);
  const unread = useMemo(() => (desk && state ? desk.unread() : []), [desk, state]);
  return { desk, state: desk ? state : { ...NOTHING, saved: marks }, outbox, unread };
}
