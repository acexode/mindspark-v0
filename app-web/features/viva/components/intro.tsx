"use client";

import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, ChatCenteredText, Clock, Printer, Quotes, SealCheck } from "@phosphor-icons/react";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import type { EducationLevel } from "@/lib/domain/student/types";
import type { VivaEngine } from "@/lib/domain/viva/types";
import type { SessionView } from "@/lib/domain/viva/view";
import { LimitNotice } from "@/components/ui/limit-notice";
import { Conferring } from "./conferring";
import { PanelMark } from "./panel-mark";
import type { PanelPerson } from "./types";
import type { SourceSummary } from "./viva-room";

interface Props {
  view: SessionView;
  panel: PanelPerson[];
  level: EducationLevel;
  source: SourceSummary;
  engine: VivaEngine | null;
  limited: LimitKind | null;
  lengthLabel: string;
  busy: boolean;
  error: { message: string; needsModel?: boolean } | null;
  onBegin: () => void;
}

const READ: Record<SourceSummary["kind"], (s: SourceSummary) => string> = {
  document: (s) => `${s.fileName ? s.fileName : "Your document"}, in ${s.sectionCount} section${s.sectionCount === 1 ? "" : "s"}`,
  course: (s) => `The module's own lessons, ${s.sectionCount} unit${s.sectionCount === 1 ? "" : "s"}`,
  brief: () => "What you wrote about yourself",
  topic: () => "Your topic",
};

/** Before the first question: who is on the panel, what they listen for, and how the session runs. */
export function Intro({ view, panel, level, source, engine, limited, lengthLabel, busy, error, onBegin }: Props) {
  if (busy) {
    const lines = source.kind === "document" ? ["Reading your document…", "Marking the parts to ask about…", "Agreeing who asks what…"] : ["Reading what you brought…", "Agreeing who asks what…"];
    return <Conferring panel={panel} title="The panel is getting ready" lines={lines} />;
  }
  const gentle = level === "secondary";
  const rules = [
    { Icon: Quotes, text: "Every question points at the part of your source it is about, so you always know what they mean." },
    { Icon: ChatCenteredText, text: gentle ? "They may ask a little more about something you said. That is normal, not a bad sign." : "Expect follow-ups on your answers. Examiners press on vague or unsupported points." },
    {
      Icon: Clock,
      text: view.timerSeconds ? `You have about ${view.timerSeconds / 60} minutes an answer. Going over is noted, never cut off.` : "There is no clock. Answer in full sentences, as you would aloud.",
    },
    { Icon: SealCheck, text: "At the end you get AI feedback on each answer and on your document. Nothing here changes your course progress." },
  ];

  return (
    <div className="viva-intro">
      <header className="viva-intro__head">
        <span className="eyebrow">{view.kindTitle}</span>
        <h1>{view.title}</h1>
        <p className="viva-intro__sub">
          {lengthLabel} · {engine === "local" ? "a simpler panel on this laptop's model" : "a full panel"}
        </p>
      </header>

      <ol className="viva-intro__panel" aria-label="Your panel">
        {panel.map((p, seat) => (
          <li key={p.id} className="viva-person" data-seat={seat % 3}>
            <PanelMark id={p.id} seat={seat} size="lg" />
            <strong className="viva-person__name">{p.name}</strong>
            <span className="viva-person__role">{seat === 0 ? `${p.role} · chairs the panel` : p.role}</span>
            <ul className="viva-person__listens" aria-label={`${p.name} listens for`}>
              {p.listensFor.map((thing) => (
                <li key={thing}>{thing}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      <div className="viva-intro__body">
        <ul className="viva-rules">
          {rules.map(({ Icon, text }) => (
            <li key={text}>
              <Icon size={20} weight="duotone" aria-hidden />
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <div className="viva-intro__start card">
          <p className="viva-intro__read">
            <span className="text-xs text-muted">The panel reads</span>
            <strong>{READ[source.kind](source)}</strong>
            {source.truncated && <span className="text-xs text-muted">It is long, so they read the start of each part.</span>}
          </p>
          {limited && <LimitNotice kind={limited} surface="viva" />}
          {error && (
            <p className="banner banner--error" role="alert">
              {error.message}
            </p>
          )}
          {engine && !error?.needsModel ? (
            <button type="button" className="btn btn--primary btn--lg btn--block" onClick={onBegin}>
              {gentle ? "I'm ready, begin" : "Call the panel in"} <ArrowRight size={18} aria-hidden />
            </button>
          ) : (
            <p className="text-sm text-secondary">A live panel needs a model, and none is available just now. Your list of likely questions works without one.</p>
          )}
          <Link className="btn btn--ghost btn--block" href={`/viva/${view.id}/questions` as Route}>
            <Printer size={18} aria-hidden /> Likely questions to print
          </Link>
        </div>
      </div>
    </div>
  );
}
