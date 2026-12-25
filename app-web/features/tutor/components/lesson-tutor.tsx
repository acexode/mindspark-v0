"use client";

import { useEffect, useRef, useState } from "react";
import { ChatsCircle } from "@phosphor-icons/react";
import { AskTutorPanel, type AskTutorScope } from "./ask-tutor-panel";
import { LESSON_TUTOR_EVENT, type LessonTutorRequest } from "./lesson-tutor-events";
import { chipLabel } from "@/lib/domain/tutor/suggestions";
import { useCurriculum } from "@/components/layout/curriculum-context";
import { chipsFor, useTutorLevel, type TutorChip } from "./tutor-tone";

const DRAWER_MIN = 360;
const DRAWER_MAX = 640;
const DRAWER_DEFAULT = 440;

interface LessonTutorProps {
  scope: Omit<AskTutorScope, "surface" | "question">;
  heading: string;
  fullTutorHref?: string;
  /** Turns on the "/" skills palette in the drawer. */
  skills?: React.ComponentProps<typeof AskTutorPanel>["skills"];
}

interface Launch extends LessonTutorRequest {
  /** Changes on every open so a chip tapped twice re-sends. */
  key: number;
}

/**
 * One chat, two doors: a floating pill and an inline "stuck?" card both open the
 * same drawer, so there is a single conversation per page. A native <dialog>
 * gives focus trapping and Esc-to-close without custom code.
 */
export function LessonTutor({ scope, heading, fullTutorHref, skills }: LessonTutorProps) {
  const level = useTutorLevel();
  const curriculum = useCurriculum();
  const casual = level !== "undergraduate";
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [launch, setLaunch] = useState<Launch | null>(null);
  // Keeps the conversation after the drawer closes; the panel mounts on first open only.
  const [mounted, setMounted] = useState(false);

  const openerRef = useRef<HTMLElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  function open(request: LessonTutorRequest = {}) {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setMounted(true);
    setLaunch({ ...request, key: Date.now() });
  }

  // The reading bar and the selection menu live outside this component, so they open the drawer by event.
  useEffect(() => {
    const onOpen = (event: Event) => open((event as CustomEvent<LessonTutorRequest | null>).detail ?? {});
    window.addEventListener(LESSON_TUTOR_EVENT, onOpen);
    return () => window.removeEventListener(LESSON_TUTOR_EVENT, onOpen);
  });

  const [suggested, setSuggested] = useState<string[] | null>(null);
  const { subjectName, subtopicId, topicId } = scope;

  // The server reads this unit's lesson and has the model write the questions; failures keep the generic chips.
  useEffect(() => {
    const controller = new AbortController();
    setSuggested(null);
    fetch("/api/v1/tutor/suggestions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ subjectName, subtopicId, topicId }),
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : { questions: [] }))
      .then((data: { questions?: string[] }) => setSuggested(Array.isArray(data.questions) ? data.questions : []))
      .catch(() => {});
    return () => controller.abort();
  }, [subjectName, subtopicId, topicId]);

  const chips: TutorChip[] =
    suggested && suggested.length > 0
      ? suggested.map((q) => ({ label: chipLabel(q), prompt: q, mode: "explain" as const }))
      : chipsFor(level, "lesson", curriculum).slice(0, 3);
  const loading = suggested === null;

  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem("tutor-drawer-width"));
      if (saved >= DRAWER_MIN) setWidth(saved);
    } catch {}
  }, []);

  /** 360–640px, and never so wide that the reading column drops below 560px beside the 64px rail. */
  const clampWidth = (value: number) =>
    Math.round(Math.max(DRAWER_MIN, Math.min(value, DRAWER_MAX, Math.max(DRAWER_MIN, window.innerWidth - 64 - 560))));

  function saveWidth(value: number | null) {
    try {
      if (value) localStorage.setItem("tutor-drawer-width", String(value));
      else localStorage.removeItem("tutor-drawer-width");
    } catch {}
  }

  function onGripKey(e: React.KeyboardEvent<HTMLDivElement>) {
    const current = width ?? DRAWER_DEFAULT;
    const step = e.shiftKey ? 64 : 16;
    const next =
      e.key === "ArrowLeft" ? current + step : e.key === "ArrowRight" ? current - step : e.key === "Home" ? DRAWER_MIN : e.key === "End" ? DRAWER_MAX : null;
    if (next === null) return;
    e.preventDefault();
    const clamped = clampWidth(next);
    setWidth(clamped);
    saveWidth(clamped);
  }

  function startResize(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    const move = (ev: PointerEvent) => setWidth(clampWidth(window.innerWidth - ev.clientX));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setWidth((w) => {
        saveWidth(w);
        return w;
      });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  // Wide screens get a docked panel that pushes the lesson aside; smaller ones a modal sheet that traps focus.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!launch || !dialog || dialog.open) return;
    if (window.matchMedia("(min-width: 1024px)").matches) dialog.show();
    else dialog.showModal();
    setIsOpen(true);
    if (dialog.open) dialog.querySelector<HTMLTextAreaElement>("textarea")?.focus();
  }, [launch]);

  // Already open: a new request (from the selection menu) still needs the message box focused.
  useEffect(() => {
    if (launch && dialogRef.current?.open) dialogRef.current.querySelector<HTMLTextAreaElement>("textarea")?.focus();
  }, [launch]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => {
      setIsOpen(false);
      openerRef.current?.focus();
    };
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  // Tells the page to make room for the docked drawer.
  useEffect(() => {
    const root = document.documentElement;
    if (isOpen && window.matchMedia("(min-width: 1024px)").matches) {
      root.dataset.tutorDrawer = "open";
      root.style.setProperty("--drawer-live-w", `${clampWidth(width ?? DRAWER_DEFAULT)}px`);
    } else {
      delete root.dataset.tutorDrawer;
      root.style.removeProperty("--drawer-live-w");
    }
    return () => {
      delete root.dataset.tutorDrawer;
      root.style.removeProperty("--drawer-live-w");
    };
  }, [isOpen, width]);

  // A docked drawer is not modal, so Esc only reaches it while focus is inside. Listen on the document so it closes
  // from anywhere, which matters once a button in the drawer has been disabled and focus has dropped to the page.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dialogRef.current?.close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen]);

  return (
    <>
      <aside className="stuck-card" aria-label="Ask the tutor">
        <div>
          <strong>{casual ? "Stuck? Ask the tutor" : "Questions on this unit?"}</strong>
          <p>{casual ? "It knows exactly what you're reading, so ask away." : "The tutor is grounded in this unit's lesson."}</p>
        </div>
        <div className="ask-tutor-chips">
          {chips.map((chip) => (
            <button
              key={chip.prompt}
              type="button"
              className="tutor-chip"
              title={chip.prompt}
              aria-busy={loading}
              onClick={() => open({ prompt: chip.prompt, mode: chip.mode, quiz: chip.quiz })}
            >
              {chip.label}
            </button>
          ))}
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => open()}>
            Type my own
          </button>
        </div>
      </aside>

      <button type="button" className="tutor-fab" onClick={() => open()} aria-controls="lesson-tutor-drawer" aria-expanded={isOpen}>
        <ChatsCircle size={20} weight="fill" aria-hidden /> Ask tutor
      </button>

      <dialog
        ref={dialogRef}
        id="lesson-tutor-drawer"
        className="tutor-drawer"
        aria-label={heading}
        style={width ? { width: `min(${width}px, 100vw)` } : undefined}
        onClick={(e) => {
          if (e.target === dialogRef.current) dialogRef.current?.close();
        }}
        onKeyDown={(e) => {
          // A docked (non-modal) dialog does not close on Esc by itself.
          if (e.key === "Escape") dialogRef.current?.close();
        }}
      >
        <div
          className="tutor-drawer-grip"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize the tutor panel"
          aria-valuemin={DRAWER_MIN}
          aria-valuemax={DRAWER_MAX}
          aria-valuenow={width ?? DRAWER_DEFAULT}
          tabIndex={0}
          title="Drag to resize, double-click to reset"
          onPointerDown={startResize}
          onKeyDown={onGripKey}
          onDoubleClick={() => {
            setWidth(null);
            saveWidth(null);
          }}
        />
        <header className="tutor-drawer-head">
          <div>
            <span className="eyebrow">Tutor</span>
            <h2>{heading}</h2>
          </div>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => dialogRef.current?.close()}>
            Close
          </button>
        </header>
        {mounted && launch && (
          <AskTutorPanel
            scope={{ ...scope, surface: "lesson" }}
            fullTutorHref={fullTutorHref}
            suggestions={suggested ?? undefined}
            skills={skills}
            autoSend={launch.prompt || launch.skill || launch.attach ? { ...launch, nonce: launch.key } : undefined}
          />
        )}
      </dialog>
    </>
  );
}
