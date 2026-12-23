"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { PencilLine } from "@phosphor-icons/react";
import type { BoardLink } from "@/lib/domain/board/types";
import { wasDrawn } from "./put-away";

/** Loaded only when asked for: a page of practice questions should not carry a drawing board. */
const SketchPad = dynamic(() => import("./sketch-pad"), { ssr: false });

/** The sketch open now, on a page with several questions: opening another puts it away. */
let putOpenAway: (() => void) | null = null;

/**
 * "Sketch it" beside a question; `sketchHelps` (lib/domain/board/sketchable.ts) says which questions. Give it a `key`
 * where one place shows one question after another. Never in a timed paper: see CLAUDE.md, The Board.
 */
export function SketchIt({ link }: { link: BoardLink }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    if (putOpenAway !== close) putOpenAway?.();
    putOpenAway = close;
    return () => {
      if (putOpenAway === close) putOpenAway = null;
    };
  }, [open, close]);
  return (
    <>
      <button type="button" className="bd-sketch-it" aria-expanded={open} onClick={() => setOpen(!open)}>
        <PencilLine size={18} aria-hidden /> {open ? "Put the sketch away" : wasDrawn(link) ? "Open your sketch" : "Sketch it"}
      </button>
      {open && <SketchPad link={link} onClose={close} />}
    </>
  );
}
