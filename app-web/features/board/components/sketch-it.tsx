"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { PencilLine } from "@phosphor-icons/react";
import type { BoardLink } from "@/lib/domain/board/types";

/** Loaded only when asked for: a page of practice questions should not carry a drawing board. */
const SketchPad = dynamic(() => import("./sketch-pad"), { ssr: false });

export function SketchIt({ link }: { link: BoardLink }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="bd-sketch-it" aria-expanded={open} onClick={() => setOpen(!open)}>
        <PencilLine size={18} aria-hidden /> {open ? "Put the sketch away" : "Sketch it"}
      </button>
      {open && <SketchPad link={link} onClose={() => setOpen(false)} />}
    </>
  );
}
