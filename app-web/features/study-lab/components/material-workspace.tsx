"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BookOpenText, ChatsCircle, ListChecks, Sparkle, Stop, Warning } from "@phosphor-icons/react";
import type { ChatMessage } from "@/lib/domain/materials/chat";
import type { PublicMaterialQuestion } from "@/lib/domain/materials/questions";
import type { MaterialTask } from "@/lib/server/ai/materials";
import { LimitNotice } from "@/components/ui/limit-notice";
import { ExplanationView } from "./explanation-view";
import { MaterialChat } from "./material-chat";
import { MaterialQuestions } from "./material-questions";
import { useMaterialRun } from "./use-material-run";

interface Props {
  materialId: string;
  /** A topic material is a study guide the app wrote; its guide is the text. */
  isTopic: boolean;
  guide: string;
  explanation: string;
  questions: PublicMaterialQuestion[];
  attempts: Record<string, boolean>;
  chat: ChatMessage[];
  /** Set when the material is longer than one run reads, so the notice shows before any run. */
  readLimit: { truncated: boolean; usedChars: number; totalChars: number };
  /** A task to start as soon as the page opens (the form sends the student here with one chosen). */
  autoRun?: MaterialTask;
}

type Tab = "study" | "practice" | "ask";

const ACTIONS: { task: MaterialTask; label: string; Icon: typeof Sparkle }[] = [
  { task: "explain", label: "Explain it", Icon: ChatsCircle },
  { task: "questions", label: "Write questions", Icon: ListChecks },
  { task: "both", label: "Both", Icon: Sparkle },
];
const TOPIC_ACTIONS: { task: MaterialTask; label: string; Icon: typeof Sparkle }[] = [
  { task: "questions", label: "New questions", Icon: ListChecks },
  { task: "explain", label: "Explain it more simply", Icon: ChatsCircle },
  { task: "topic", label: "Write the guide again", Icon: Sparkle },
];

/** Runs tasks on one material: read the guide or explanation, practise with questions, and ask about it. */
export function MaterialWorkspace({ materialId, isTopic, guide, explanation, questions, attempts, chat, readLimit, autoRun }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { state, run, stop } = useMaterialRun(materialId, { explanation, guide, questions });
  const started = useRef(false);
  const [tab, setTab] = useState<Tab>("study");
  const running = state.status === "running";
  const info = state.readInfo ?? readLimit;
  const hasText = isTopic ? Boolean(state.guide.trim()) : true;

  // Start the task chosen on the form once, then drop it from the address so a refresh does not run it again.
  useEffect(() => {
    if (!autoRun || started.current) return;
    started.current = true;
    router.replace(pathname);
    void start(autoRun);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun, pathname, router]);

  function start(task: MaterialTask) {
    // Show where the work will appear.
    setTab(task === "questions" ? "practice" : "study");
    return run(task);
  }

  const tabs: { id: Tab; label: string; Icon: typeof Sparkle; count?: number }[] = [
    { id: "study", label: isTopic ? "Study guide" : "Explanation", Icon: BookOpenText },
    { id: "practice", label: "Practice", Icon: ListChecks, count: state.questions.length || undefined },
    { id: "ask", label: "Ask", Icon: ChatsCircle },
  ];

  return (
    <div className="material-workspace">
      <div className="material-toolbar">
        <div className="material-actions" role="group" aria-label="What should Mindspark do with this?">
          {(isTopic ? TOPIC_ACTIONS : ACTIONS).map(({ task, label, Icon }) => (
            <button key={task} type="button" className="btn btn--secondary" disabled={running || (task !== "topic" && !hasText)} onClick={() => void start(task)}>
              <Icon size={18} aria-hidden /> {label}
            </button>
          ))}
          {running && (
            <button type="button" className="btn btn--ghost" onClick={stop}>
              <Stop size={18} weight="fill" aria-hidden /> Stop
            </button>
          )}
        </div>
        {running && (
          <p className="material-status" role="status">
            <span className="material-status__dot" aria-hidden />
            {state.part ? `Writing part ${state.part.index} of ${state.part.total}…` : "Getting started…"}
          </p>
        )}
      </div>

      {info.truncated && (
        <p className="banner banner--warning">
          <Warning size={20} aria-hidden /> Only the first {info.usedChars.toLocaleString("en")} of {info.totalChars.toLocaleString("en")} characters are read in one go. Paste or upload the
          rest as a separate material to cover it.
        </p>
      )}
      {state.infos.map((info) => (
        <p key={info} className="banner banner--info">
          {info}
        </p>
      ))}
      {/* A model that failed is only worth mentioning when the run did not recover from it. */}
      {state.error && state.notes.map((note) => (
        <p key={note} className="banner banner--info">
          {note}
        </p>
      ))}
      {state.limited && <LimitNotice kind={state.limited} surface="study-lab" />}
      {state.error && (
        <p className="banner banner--error" role="alert">
          {state.error}
        </p>
      )}

      <div className="lab-tabs" role="tablist" aria-label="Sections">
        {tabs.map(({ id, label, Icon, count }) => (
          <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} className="lab-tabs__tab" onClick={() => setTab(id)}>
            <Icon size={18} weight={tab === id ? "fill" : "regular"} aria-hidden /> {label}
            {count !== undefined && <span className="lab-tabs__count">{count}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="panel-study" aria-labelledby="tab-study" hidden={tab !== "study"} className="lab-panel">
        {isTopic && (
          <section className="card card--padded material-section" aria-busy={running}>
            {state.guide ? (
              <ExplanationView text={state.guide} />
            ) : (
              <div className="lab-panel__empty">
                <Sparkle size={28} weight="duotone" aria-hidden />
                <p>{running ? "Writing your study guide…" : "The study guide has not been written yet."}</p>
                {!running && (
                  <button type="button" className="btn btn--primary" onClick={() => void start("topic")}>
                    Write the study guide
                  </button>
                )}
              </div>
            )}
            {state.guide && <p className="text-xs text-muted">Written by an AI and not checked against a textbook. Confirm anything important with your course notes.</p>}
          </section>
        )}
        {(state.explanation || (!isTopic && running)) && (
          <section className="card card--padded material-section" aria-labelledby="explain-title" aria-busy={running}>
            <h2 id="explain-title" className="heading-3">
              {isTopic ? "In simpler words" : "Explanation"}
            </h2>
            {state.explanation ? <ExplanationView text={state.explanation} /> : <p className="text-muted">Reading your material…</p>}
            <p className="text-xs text-muted">Written by an AI from your material. Check it against your notes before relying on it.</p>
          </section>
        )}
        {!isTopic && !state.explanation && !running && <p className="empty-note">Choose “Explain it” above and Mindspark will explain this material in plain words.</p>}
      </div>

      <div role="tabpanel" id="panel-practice" aria-labelledby="tab-practice" hidden={tab !== "practice"} className="lab-panel">
        {state.questions.length > 0 ? (
          <section className="material-section" aria-labelledby="questions-title">
            <h2 id="questions-title" className="heading-3">
              Practice questions <span className="text-sm text-muted">({state.questions.length})</span>
            </h2>
            <p className="text-xs text-muted">Written by an AI, and each one quotes the part of {isTopic ? "the guide" : "your material"} it comes from. They do not count towards your course progress.</p>
            <MaterialQuestions key={state.questions.map((q) => q.id).join(",")} materialId={materialId} questions={state.questions} earlier={attempts} />
          </section>
        ) : (
          <div className="lab-panel__empty card card--padded">
            <ListChecks size={28} weight="duotone" aria-hidden />
            <p>{running ? "Questions will appear here as they are written." : "No questions yet."}</p>
            {!running && hasText && (
              <button type="button" className="btn btn--primary" onClick={() => void start("questions")}>
                Write questions
              </button>
            )}
          </div>
        )}
      </div>

      <div role="tabpanel" id="panel-ask" aria-labelledby="tab-ask" hidden={tab !== "ask"} className="lab-panel">
        <MaterialChat materialId={materialId} initial={chat} unavailable={hasText ? undefined : "Write the study guide first, then ask about it."} />
      </div>
    </div>
  );
}
