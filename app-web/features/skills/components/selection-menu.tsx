"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { ChatTeardropText, ChatsCircle, Note, Sparkle } from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import { openLessonTutor } from "@/features/tutor/components/lesson-tutor-events";
import type { SelectionInput } from "@/lib/domain/skills/selection";
import { SelectionNotesSheet } from "./selection-notes-sheet";
import { useLessonSelection } from "./use-lesson-selection";

interface Action {
  id: string;
  label: string;
  icon: Icon;
  run: (selection: SelectionInput) => void;
}

const GAP = 10;
const EDGE = 12;

function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(pointer: coarse)");
    setCoarse(query.matches);
    const onChange = () => setCoarse(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return coarse;
}

/**
 * Highlight text in a lesson and a small menu offers skills on just that part
 * (plan §7.3). With a mouse it floats above the highlight; on a phone it is a
 * bar at the bottom of the screen, clear of the system's own copy menu and the
 * selection handles. Keyboard: Tab moves into the menu, arrows move along it,
 * Esc leaves it. The menu never takes focus or the highlight on its own.
 */
export function SelectionMenu({ containerRef, subtopicId, lessonNotesHref }: { containerRef: RefObject<HTMLElement | null>; subtopicId: string; lessonNotesHref?: string }) {
  const coarse = useCoarsePointer();
  const [selection, clear] = useLessonSelection(containerRef, coarse);
  const [notesFor, setNotesFor] = useState<SelectionInput | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  const actions: Action[] = [
    { id: "explain", label: "Explain this", icon: Sparkle, run: (s) => openLessonTutor({ prompt: "Explain this part of the lesson to me.", mode: "explain", selection: s }) },
    { id: "socrates", label: "Socrates on this", icon: ChatTeardropText, run: (s) => openLessonTutor({ skill: "socrates", selection: s }) },
    { id: "sticky", label: "Make sticky notes", icon: Note, run: (s) => setNotesFor(s) },
    { id: "ask", label: "Ask the tutor", icon: ChatsCircle, run: (s) => openLessonTutor({ attach: true, selection: s }) },
  ];

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!selection || !menu || coarse) return setPosition(null);
    const { width, height } = menu.getBoundingClientRect();
    const centre = (selection.rect.left + selection.rect.right) / 2;
    const left = Math.min(Math.max(centre - width / 2, EDGE), window.innerWidth - width - EDGE);
    const above = selection.rect.top - height - GAP;
    // Below the highlight when there is no room above it (under the sticky reading bar).
    const top = above < 72 ? selection.rect.bottom + GAP : above;
    setPosition({ top, left });
  }, [selection, coarse]);

  // Tab from the page (not from a field) jumps into the menu while it is showing.
  useEffect(() => {
    if (!selection) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Tab" || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
      const focused = document.activeElement;
      if (menuRef.current?.contains(focused)) return;
      const onPage =
        !focused || focused === document.body || (containerRef.current?.contains(focused) && !focused.matches("input, textarea, select, button, a[href], [tabindex]"));
      if (!onPage) return;
      event.preventDefault();
      menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selection, containerRef]);

  function onMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (next) {
      event.preventDefault();
      buttons[(index + next + buttons.length) % buttons.length]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      clear();
    }
  }

  function choose(action: Action) {
    if (!selection) return;
    const input: SelectionInput = { text: selection.text, blocks: selection.blocks };
    clear();
    action.run(input);
  }

  return (
    <>
      {selection && (
        <div
          ref={menuRef}
          role="toolbar"
          aria-label="Use the highlighted text"
          aria-orientation="horizontal"
          className={`sel-menu${coarse ? " is-bar" : ""}`}
          data-placed={coarse || position ? "" : undefined}
          style={position ? { top: position.top, left: position.left } : undefined}
          onKeyDown={onMenuKey}
          // Clicking the menu must not clear the highlight before the action reads it.
          onPointerDown={(event) => event.preventDefault()}
        >
          {actions.map((action, index) => (
            <button key={action.id} type="button" className="sel-menu__btn" tabIndex={index === 0 ? 0 : -1} onClick={() => choose(action)}>
              <action.icon size={coarse ? 20 : 17} weight="duotone" aria-hidden />
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      )}
      <span className="sr-only" role="status">
        {selection ? "Highlight tools are showing. Press Tab to use them." : ""}
      </span>
      {notesFor && <SelectionNotesSheet subtopicId={subtopicId} selection={notesFor} lessonNotesHref={lessonNotesHref} onClose={() => setNotesFor(null)} />}
    </>
  );
}
