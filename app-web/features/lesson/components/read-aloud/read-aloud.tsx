"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { SpeakerHigh } from "@phosphor-icons/react";
import type { PublicLesson, PublicQuestion } from "@/lib/content/schema";
import { lessonSegments, type SpeakableQuestion } from "@/lib/domain/read-aloud/lesson";
import { useReadAloud } from "./use-read-aloud";
import { ReadAloudDock } from "./read-aloud-dock";

/**
 * "Listen" in the reading bar, and the player it opens. Speech is the browser's own (window.speechSynthesis),
 * so it works offline with the voices installed on the laptop. Hidden when the student turns read-aloud off
 * in their profile (`data-read-aloud="off"` on <html>).
 */
export function ReadAloud({ lesson, checkQuestions }: { lesson: PublicLesson; checkQuestions: PublicQuestion[] }) {
  const [open, setOpen] = useState(false);
  // Listen pressed before the browser reported its voices: start as soon as they arrive.
  const [waiting, setWaiting] = useState(false);

  const buildSegments = useCallback(() => {
    const questions: Record<string, SpeakableQuestion> = {};
    for (const q of checkQuestions) questions[q.id] = { id: q.id, stem: q.stem, options: q.options };
    // Options are shuffled on screen, so they are read in the order the page shows them.
    const optionOrder: Record<string, string[]> = {};
    lesson.blocks.forEach((block, index) => {
      if (block.type !== "check") return;
      const buttons = document.querySelectorAll<HTMLElement>(`[data-speak-block="${index}"] [data-option-id]`);
      optionOrder[block.questionId] = Array.from(buttons, (b) => b.dataset.optionId ?? "");
    });
    return lessonSegments({ title: lesson.title, blocks: lesson.blocks, questions, optionOrder });
  }, [lesson, checkQuestions]);

  const reader = useReadAloud(buildSegments);
  const { start, stop, toggle, next, previous, status, support } = reader;

  const listen = useCallback(() => {
    setOpen(true);
    if (support === "ready") start();
    else setWaiting(true);
  }, [support, start]);

  useEffect(() => {
    if (!waiting || support === "checking") return;
    setWaiting(false);
    if (support === "ready") start();
  }, [waiting, support, start]);

  const close = useCallback(() => {
    stop();
    setWaiting(false);
    setOpen(false);
  }, [stop]);

  // Alt+R listen / pause / resume, Alt+. next, Alt+, previous, Esc stop. `code` keeps them on any keyboard layout.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (document.documentElement.dataset.readAloud === "off") return;
      if (event.altKey && !event.ctrlKey && !event.metaKey) {
        if (event.code === "KeyR") {
          event.preventDefault();
          if (status === "idle") listen();
          else toggle();
        } else if (event.code === "Period" && status !== "idle") {
          event.preventDefault();
          next();
        } else if (event.code === "Comma" && status !== "idle") {
          event.preventDefault();
          previous();
        }
      } else if (event.key === "Escape" && open && !event.defaultPrevented) {
        const target = event.target as HTMLElement | null;
        if (target?.closest("[role=dialog], input, textarea")) return;
        close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status, open, listen, toggle, next, previous, close]);

  return (
    <>
      <button
        type="button"
        className="btn btn--secondary btn--sm read-aloud-trigger"
        aria-pressed={open}
        aria-keyshortcuts="Alt+R"
        title="Read this lesson aloud (Alt+R)"
        onClick={() => (open ? close() : listen())}
      >
        <SpeakerHigh size={16} weight={open ? "fill" : "regular"} aria-hidden /> Listen
      </button>
      {open && createPortal(<ReadAloudDock reader={reader} onStart={listen} onClose={close} />, document.body)}
    </>
  );
}
