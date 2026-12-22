"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle, Circle } from "@phosphor-icons/react";
import type { SessionView } from "@/lib/server/homework/view";
import { HelpPanel } from "./help-panel";
import { PracticePanel } from "./practice-panel";
import { QuestionHead } from "./question-head";
import { WarmUp } from "./warm-up";
import { WorkingPanel } from "./working-panel";

type Stage = "check" | "help" | "working" | "practice";

const plain = (text: string) => text.replace(/\$+/g, "").replace(/\\[a-z]+/gi, "").replace(/[{}]/g, "").replace(/\s+/g, " ").trim();

/**
 * One homework session, once its questions are confirmed: the questions down the side (a strip on a phone), and the
 * chosen question with its four stages: a quick check (only when offered), help, the student's working, practice.
 */
export function HomeworkDesk({ initial, initialItem, gamified }: { initial: SessionView; initialItem?: string; gamified: boolean }) {
  const [view, setView] = useState(initial);
  const [selected, setSelected] = useState(() => (initial.items.some((i) => i.item.id === initialItem) ? initialItem! : initial.items[0]!.item.id));
  const [stages, setStages] = useState<Record<string, Stage>>({});
  const rail = useRef<HTMLOListElement>(null);
  const current = view.items.find((i) => i.item.id === selected) ?? view.items[0]!;
  const item = current.item;

  const checkOpen = Boolean(item.check && !item.check.skipped && Object.keys(item.check.answered).length < item.check.questionIds.length);
  const stage: Stage = stages[item.id] ?? (checkOpen ? "check" : "help");
  const setStage = (next: Stage) => setStages((all) => ({ ...all, [item.id]: next }));

  const tabs: Array<{ value: Stage; label: string }> = [
    ...(item.check ? [{ value: "check" as const, label: "Quick check" }] : []),
    { value: "help", label: "Get help" },
    { value: "working", label: "Check my working" },
    { value: "practice", label: "Practise" },
  ];

  // On a phone the questions are a sideways strip: keep the chosen one in view (without scrolling the page).
  useEffect(() => {
    const list = rail.current;
    const on = list?.querySelector<HTMLElement>(".is-on");
    if (list && on && list.scrollWidth > list.clientWidth) list.scrollLeft = on.offsetLeft - list.offsetLeft - 8;
  }, [selected]);

  function choose(id: string) {
    setSelected(id);
    const url = new URL(window.location.href);
    url.searchParams.set("q", id);
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="hw-desk">
      <header className="hw-desk__head">
        <p className="hw-head__eyebrow">
          Homework · {view.items.length} question{view.items.length === 1 ? "" : "s"}
        </p>
        <h1 className="hw-desk__title">{view.session.title}</h1>
      </header>

      <div className="hw-desk__body">
        {view.items.length > 1 && (
          <nav className="hw-rail" aria-label="Your questions">
            <ol ref={rail}>
              {view.items.map(({ item: it, subtopic }, i) => {
                const worked = it.turns.length > 0 || Boolean(it.attempt);
                return (
                  <li key={it.id}>
                    <button type="button" className={`hw-rail__item${it.id === item.id ? " is-on" : ""}`} aria-current={it.id === item.id ? "true" : undefined} onClick={() => choose(it.id)}>
                      <span className="hw-rail__num">{it.label ?? i + 1}</span>
                      <span className="hw-rail__text">
                        <span className="hw-rail__q">{plain(it.text)}</span>
                        <span className="hw-rail__topic">{subtopic?.name ?? "Not placed in a lesson"}</span>
                      </span>
                      {worked ? <CheckCircle size={18} weight="fill" className="hw-rail__mark is-done" aria-label="Worked on" /> : <Circle size={18} className="hw-rail__mark" aria-hidden />}
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        )}

        <div className="hw-focus" key={item.id}>
          <QuestionHead sessionId={view.session.id} view={current} index={view.items.indexOf(current)} onView={setView} />

          <div className="hw-stages" role="tablist" aria-label="What to do with this question">
            {tabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                id={`hw-stage-${tab.value}`}
                aria-selected={stage === tab.value}
                aria-controls="hw-stage-panel"
                className="hw-stages__tab"
                onClick={() => setStage(tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div id="hw-stage-panel" role="tabpanel" aria-labelledby={`hw-stage-${stage}`} className="hw-stage">
            {stage === "check" && item.check && <WarmUp sessionId={view.session.id} view={current} onView={setView} onDone={() => setStage("help")} />}
            {stage === "help" && <HelpPanel sessionId={view.session.id} view={current} onView={setView} />}
            {stage === "working" && <WorkingPanel sessionId={view.session.id} view={current} onView={setView} onHelp={() => setStage("help")} />}
            {stage === "practice" && <PracticePanel sessionId={view.session.id} view={current} gamified={gamified} />}
          </div>
        </div>
      </div>
    </div>
  );
}
