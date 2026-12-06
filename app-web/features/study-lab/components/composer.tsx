"use client";

import { useState } from "react";
import { FileArrowUp, NotePencil, Sparkle } from "@phosphor-icons/react";
import { MaterialForm } from "./material-form";
import { TopicForm } from "./topic-form";

type Mode = "topic" | "paste" | "upload";

const MODES: { value: Mode; title: string; hint: string; Icon: typeof Sparkle; badge?: string }[] = [
  { value: "topic", title: "Create from a topic", hint: "No notes? Type a topic and get a study guide and questions", Icon: Sparkle, badge: "New" },
  { value: "paste", title: "Paste your notes", hint: "Lecture notes or a passage", Icon: NotePencil },
  { value: "upload", title: "Upload a file", hint: "PDF, Word, text or Markdown", Icon: FileArrowUp },
];

interface Props {
  online: boolean;
  audience?: string;
  suggestions: string[];
}

/** One place to start: pick how to bring material in, then fill in just that form. */
export function Composer({ online, audience, suggestions }: Props) {
  const [mode, setMode] = useState<Mode>("topic");
  return (
    <section className="composer card" aria-label="Add study material">
      <div className="composer__tabs" role="tablist" aria-label="How do you want to start?">
        {MODES.map(({ value, title, hint, Icon, badge }) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`composer-tab-${value}`}
            aria-selected={mode === value}
            aria-controls="composer-panel"
            className="composer__tab"
            onClick={() => setMode(value)}
          >
            <span className="composer__tab-icon" aria-hidden>
              <Icon size={22} weight={mode === value ? "fill" : "regular"} />
            </span>
            <span className="composer__tab-text">
              <strong>
                {title} {badge && <span className="badge badge--brand">{badge}</span>}
              </strong>
              <small>{hint}</small>
            </span>
          </button>
        ))}
      </div>
      <div id="composer-panel" role="tabpanel" aria-labelledby={`composer-tab-${mode}`} className="composer__panel">
        {mode === "topic" ? <TopicForm online={online} audience={audience} suggestions={suggestions} /> : <MaterialForm key={mode} mode={mode} sendsOnline={online} />}
      </div>
    </section>
  );
}
