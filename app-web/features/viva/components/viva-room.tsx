"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import type { EducationLevel } from "@/lib/domain/student/types";
import type { SourceKind, VivaEngine } from "@/lib/domain/viva/types";
import type { SessionView } from "@/lib/domain/viva/view";
import type { PanelPerson } from "./types";
import { answerViva, beginViva, endViva, passViva, reportViva } from "@/features/viva/server/actions";
import { LimitNotice } from "@/components/ui/limit-notice";
import { Intro } from "./intro";
import { QuestionStage } from "./question-stage";
import { ReportView } from "./report-view";
import { SidePanel } from "./side-panel";
import { Transcript } from "./transcript";
import { Conferring } from "./conferring";

export interface SourceSummary {
  kind: SourceKind;
  fileName?: string;
  truncated: boolean;
  sectionCount: number;
}

interface Props {
  initial: SessionView;
  panel: PanelPerson[];
  level: EducationLevel;
  source: SourceSummary;
  engineNow: VivaEngine | null;
  limitedNow: LimitKind | null;
  lengthLabel: string;
}

/**
 * The session, one state at a time: the panel is introduced, then questions are asked one by one, then the report.
 * Every step is decided on the server; this only shows the current state and sends the student's answer.
 */
export function VivaRoom({ initial, panel, level, source, engineNow, limitedNow, lengthLabel }: Props) {
  const [view, setView] = useState(initial);
  const [error, setError] = useState<{ message: string; needsModel?: boolean } | null>(null);
  const [limited, setLimited] = useState<LimitKind | null>(limitedNow);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<"begin" | "answer" | "report" | null>(null);
  const asked = useRef(false);

  function run(kind: "begin" | "answer" | "report", action: () => ReturnType<typeof beginViva>) {
    setError(null);
    setBusy(kind);
    start(async () => {
      const out = await action();
      setBusy(null);
      if (out.limited) setLimited(out.limited);
      if (out.ok) setView(out.view);
      else setError({ message: out.message, needsModel: out.needsModel });
    });
  }

  // A finished session without its report asks for it once, as soon as it is shown.
  useEffect(() => {
    if (view.status === "finished" && !view.report && !asked.current && view.turns.some((t) => t.answer)) {
      asked.current = true;
      run("report", () => reportViva(view.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.status, view.report, view.id]);

  if (view.status === "ready") {
    return (
      <Intro
        view={view}
        panel={panel}
        level={level}
        source={source}
        engine={engineNow}
        limited={limited}
        lengthLabel={lengthLabel}
        busy={busy === "begin"}
        error={error}
        onBegin={() => run("begin", () => beginViva(view.id))}
      />
    );
  }

  if (view.status === "finished") {
    if (view.report) return <ReportView view={view} panel={panel} />;
    const nothing = !view.turns.some((t) => t.answer);
    return (
      <div className="viva-wait">
        {busy === "report" || pending ? (
          <Conferring panel={panel} title="The panel is writing your feedback" lines={["Reading your answers again…", "Scoring each answer…", "Choosing what to fix first…"]} />
        ) : (
          <div className="viva-wait__card card">
            <h1 className="heading-2">{nothing ? "The session ended before any answers" : "Your answers are saved"}</h1>
            <p className="text-secondary">
              {nothing ? "There is nothing to give feedback on yet. Start a new session when you are ready." : (error?.message ?? "Feedback is not written yet.")}
            </p>
            {limited && <LimitNotice kind={limited} surface="viva" />}
            <div className="viva-wait__actions">
              {!nothing && (
                <button type="button" className="btn btn--primary" onClick={() => run("report", () => reportViva(view.id))}>
                  Try again
                </button>
              )}
              <a className="btn btn--secondary" href={`/viva/${view.id}/questions`}>
                Likely questions to print
              </a>
            </div>
          </div>
        )}
      </div>
    );
  }

  const current = view.current;
  return (
    <div className="viva-live">
      <div className="viva-live__main">
        <Transcript turns={view.turns.filter((t) => t.id !== current?.id)} panel={panel} />
        {current ? (
          <QuestionStage
            key={current.id}
            turn={current}
            panel={panel}
            timerSeconds={view.timerSeconds}
            busy={busy === "answer"}
            error={error?.message ?? null}
            onAnswer={(text) => run("answer", () => answerViva(view.id, current.id, text))}
            onPass={() => run("answer", () => passViva(view.id, current.id))}
          />
        ) : null}
        {limited && <LimitNotice kind={limited} surface="viva" />}
      </div>
      <SidePanel view={view} panel={panel} speaking={busy === "answer" ? null : (current?.personaId ?? null)} onEnd={() => run("answer", () => endViva(view.id))} ending={pending} />
    </div>
  );
}
