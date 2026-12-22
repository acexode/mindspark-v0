"use client";

import { useId, useState, type RefObject } from "react";
import { FileArrowUp, NotePencil } from "@phosphor-icons/react";
import { ACCEPTED_EXTENSIONS, MAX_PASTED_CHARS } from "@/lib/domain/materials/sections";
import type { VivaKind } from "@/lib/domain/viva/types";
import type { CourseOption } from "@/lib/server/viva/source";

export interface SourceState {
  mode: "upload" | "paste";
  title: string;
  text: string;
  brief: string;
  topic: string;
  courseId: string;
  topicId: string;
}

interface Props {
  kind: Pick<VivaKind, "id" | "source" | "level">;
  state: SourceState;
  onChange: (next: SourceState) => void;
  fileRef: RefObject<HTMLInputElement | null>;
  courses: CourseOption[];
}

/** What a student might write about themselves, as prompts rather than a form to fill. */
const BRIEF_PROMPTS = ["your name, class and school", "the subjects you enjoy and one you find hard", "something you are proud of", "what you want to become, and why"];
/** Topics in the style of the oral English test, as examples only: the student types their own. */
const TOPIC_EXAMPLES = ["The importance of reading", "My favourite festival", "How to keep our environment clean", "The person I admire most"];

/** The part of the setup form that changes with the kind of session: a document, a course module, a few lines, or a topic. */
export function SourceFields({ kind, state, onChange, fileRef, courses }: Props) {
  const id = useId();
  const [fileName, setFileName] = useState("");
  const set = (patch: Partial<SourceState>) => onChange({ ...state, ...patch });

  if (kind.source === "brief") {
    return (
      <div className="field">
        <label className="field__label" htmlFor={`${id}-brief`}>
          Tell the panel about yourself
        </label>
        <textarea id={`${id}-brief`} className="input viva-form__text" rows={7} maxLength={2_500} value={state.brief} onChange={(e) => set({ brief: e.target.value })} aria-describedby={`${id}-brief-hint`} />
        <span id={`${id}-brief-hint`} className="field__hint">
          A short paragraph or two: {BRIEF_PROMPTS.join("; ")}. The panel asks about what you write here.
        </span>
      </div>
    );
  }

  if (kind.source === "topic") {
    return (
      <div className="field">
        <label className="field__label" htmlFor={`${id}-topic`}>
          Your topic
        </label>
        <input id={`${id}-topic`} className="input" maxLength={200} value={state.topic} onChange={(e) => set({ topic: e.target.value })} placeholder="Type the topic you were given" />
        <div className="viva-chips" aria-label="Examples">
          {TOPIC_EXAMPLES.map((topic) => (
            <button key={topic} type="button" className="viva-chip" onClick={() => set({ topic })}>
              {topic}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (kind.source === "course") {
    const course = courses.find((c) => c.courseId === state.courseId) ?? courses[0];
    if (!course) return <p className="banner banner--info">None of your courses has lessons to be examined on yet. Pick courses with lessons in your profile, or try another kind of session.</p>;
    return (
      <div className="viva-form__pair">
        <div className="field">
          <label className="field__label" htmlFor={`${id}-course`}>
            Course
          </label>
          <select id={`${id}-course`} className="select" value={course.courseId} onChange={(e) => set({ courseId: e.target.value, topicId: courses.find((c) => c.courseId === e.target.value)?.modules[0]?.id ?? "" })}>
            {courses.map((c) => (
              <option key={c.courseId} value={c.courseId}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field__label" htmlFor={`${id}-module`}>
            Module
          </label>
          <select id={`${id}-module`} className="select" value={state.topicId} onChange={(e) => set({ topicId: e.target.value })}>
            {course.modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.lessons} {m.lessons === 1 ? "unit" : "units"})
              </option>
            ))}
          </select>
        </div>
        <p className="field__hint viva-form__wide">The examiners question you on this module&apos;s own lessons, and point at the unit each question comes from.</p>
      </div>
    );
  }

  return (
    <div className="viva-form__doc">
      <div className="segmented" role="radiogroup" aria-label="How to bring your document">
        <button type="button" role="radio" aria-checked={state.mode === "upload"} className="segmented__btn" onClick={() => set({ mode: "upload" })}>
          <FileArrowUp size={16} aria-hidden /> Upload a file
        </button>
        <button type="button" role="radio" aria-checked={state.mode === "paste"} className="segmented__btn" onClick={() => set({ mode: "paste" })}>
          <NotePencil size={16} aria-hidden /> Paste the text
        </button>
      </div>
      <div className="field">
        <label className="field__label" htmlFor={`${id}-title`}>
          Title (optional)
        </label>
        <input id={`${id}-title`} className="input" maxLength={120} value={state.title} onChange={(e) => set({ title: e.target.value })} placeholder={kind.level === "secondary" ? "e.g. A water filter from local materials" : "e.g. Web-based hostel allocation system"} />
      </div>
      {state.mode === "upload" ? (
        <div className="field">
          <label className="field__label" htmlFor={`${id}-file`}>
            File
          </label>
          <input id={`${id}-file`} ref={fileRef} className="input viva-form__file" type="file" accept={ACCEPTED_EXTENSIONS.join(",")} onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")} />
          <span className="field__hint">{fileName || "PDF, Word (.docx), .txt or .md, up to 5 MB. Headings like “Chapter Three” or “Methodology” help the panel find its way."}</span>
        </div>
      ) : (
        <div className="field">
          <label className="field__label" htmlFor={`${id}-text`}>
            Your document
          </label>
          <textarea id={`${id}-text`} className="input viva-form__text" rows={9} maxLength={MAX_PASTED_CHARS} value={state.text} onChange={(e) => set({ text: e.target.value })} placeholder="Paste your report, proposal or write-up, headings included" />
          <span className="field__hint text-num">
            {state.text.length.toLocaleString("en")} / {MAX_PASTED_CHARS.toLocaleString("en")} characters
          </span>
        </div>
      )}
    </div>
  );
}
