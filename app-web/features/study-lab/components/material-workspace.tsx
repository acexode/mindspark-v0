"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { ChatsCircle, ListChecks, Sparkle, Stop, Warning } from "@phosphor-icons/react";
import type { PublicMaterialQuestion } from "@/lib/domain/materials/questions";
import type { MaterialTask } from "@/lib/server/ai/materials";
import { ExplanationView } from "./explanation-view";
import { MaterialQuestions } from "./material-questions";
import { useMaterialRun } from "./use-material-run";

interface Props {
  materialId: string;
  explanation: string;
  questions: PublicMaterialQuestion[];
  attempts: Record<string, boolean>;
  /** Set when the material is longer than one run reads, so the notice shows before any run. */
  readLimit: { truncated: boolean; usedChars: number; totalChars: number };
  /** A task to start as soon as the page opens (the form sends the student here with one chosen). */
  autoRun?: MaterialTask;
}

const ACTIONS: { task: MaterialTask; label: string; Icon: typeof Sparkle }[] = [
  { task: "explain", label: "Explain it", Icon: ChatsCircle },
  { task: "questions", label: "Write questions", Icon: ListChecks },
  { task: "both", label: "Both", Icon: Sparkle },
];

/** Runs tasks on one material and shows the explanation as it is written, then the questions to practise. */
export function MaterialWorkspace({ materialId, explanation, questions, attempts, readLimit, autoRun }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { state, run, stop } = useMaterialRun(materialId, { explanation, questions });
  const started = useRef(false);
  const running = state.status === "running";
  const info = state.readInfo ?? readLimit;

  // Start the task chosen on the form once, then drop it from the address so a refresh does not run it again.
  useEffect(() => {
    if (!autoRun || started.current) return;
    started.current = true;
    router.replace(pathname);
    void run(autoRun);
  }, [autoRun, pathname, router, run]);

  return (
    <div className="material-workspace">
      <div className="material-actions" role="group" aria-label="What should Mindspark do with this?">
        {ACTIONS.map(({ task, label, Icon }) => (
          <button key={task} type="button" className="btn btn--secondary" disabled={running} onClick={() => void run(task)}>
            <Icon size={18} aria-hidden /> {label}
          </button>
        ))}
        {running && (
          <button type="button" className="btn btn--ghost" onClick={stop}>
            <Stop size={18} weight="fill" aria-hidden /> Stop
          </button>
        )}
      </div>

      {info.truncated && (
        <p className="banner banner--warning">
          <Warning size={20} aria-hidden /> Only the first {info.usedChars.toLocaleString("en")} of {info.totalChars.toLocaleString("en")} characters are read in one go. Paste or upload the
          rest as a separate material to cover it.
        </p>
      )}
      {state.notes.map((note) => (
        <p key={note} className="banner banner--info">
          {note}
        </p>
      ))}
      {state.error && (
        <p className="banner banner--error" role="alert">
          {state.error}
        </p>
      )}

      {(state.explanation || (running && state.part)) && (
        <section className="card card--padded material-section" aria-labelledby="explain-title" aria-busy={running}>
          <h2 id="explain-title" className="heading-3">
            Explanation
          </h2>
          {state.explanation ? <ExplanationView text={state.explanation} /> : <p className="text-muted">Reading your material…</p>}
          {running && state.part && (
            <p className="text-xs text-muted" role="status">
              Working on part {state.part.index} of {state.part.total}…
            </p>
          )}
          <p className="text-xs text-muted">Written by an AI from your material. Check it against your notes before relying on it.</p>
        </section>
      )}

      {state.questions.length > 0 && (
        <section className="material-section" aria-labelledby="questions-title">
          <h2 id="questions-title" className="heading-3">
            Practice questions <span className="text-sm text-muted">({state.questions.length})</span>
          </h2>
          <p className="text-xs text-muted">Written by an AI, and each one quotes the part of your material it comes from. They do not count towards your course progress.</p>
          <MaterialQuestions key={state.questions.map((q) => q.id).join(",")} materialId={materialId} questions={state.questions} earlier={attempts} />
        </section>
      )}

      {state.status === "idle" && !state.explanation && state.questions.length === 0 && <p className="empty-note">Choose what you want Mindspark to do with this material.</p>}
    </div>
  );
}
