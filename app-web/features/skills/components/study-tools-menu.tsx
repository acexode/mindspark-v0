"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useId, useRef, useState } from "react";
import { CaretDown, Toolbox } from "@phosphor-icons/react";
import { openLessonTutor } from "@/features/tutor/components/lesson-tutor-events";
import { SkillIcon } from "./skill-icon";

export interface StudyTool {
  id: string;
  name: string;
  icon: string;
  href: string;
  ready: boolean;
  /** Dialogue skills run in the lesson's tutor drawer instead of opening a page. */
  inTutor?: boolean;
}

/** The lesson's "Study tools" button: the skills that work on this lesson, ready ones first. */
export function StudyToolsMenu({ tools }: { tools: StudyTool[] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const sorted = [...tools].sort((a, b) => Number(b.ready) - Number(a.ready));

  return (
    <div className="study-tools" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="revise-link study-tools__button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <Toolbox size={16} weight="duotone" aria-hidden />
        <span>Study tools</span>
        <CaretDown size={12} weight="bold" aria-hidden className="study-tools__caret" />
      </button>
      <div className="study-tools__menu" id={menuId} hidden={!open}>
        <p className="study-tools__label">For this lesson</p>
        <ul>
          {sorted.map((tool) => {
            const inside = (
              <>
                <span className="study-tools__icon">
                  <SkillIcon name={tool.icon} size={18} weight="duotone" />
                </span>
                <span className="study-tools__name">{tool.name}</span>
                <span className="study-tools__state" data-ready={tool.ready}>
                  {tool.inTutor ? "Tutor" : tool.ready ? "Ready" : "Soon"}
                </span>
              </>
            );
            return (
              <li key={tool.id}>
                {tool.inTutor ? (
                  <button
                    type="button"
                    className="study-tools__item"
                    onClick={() => {
                      setOpen(false);
                      openLessonTutor({ skill: tool.id });
                    }}
                  >
                    {inside}
                  </button>
                ) : (
                  <Link href={tool.href as Route} className="study-tools__item" onClick={() => setOpen(false)}>
                    {inside}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
        <Link href="/skills" className="study-tools__all" onClick={() => setOpen(false)}>
          All skills
        </Link>
      </div>
    </div>
  );
}
