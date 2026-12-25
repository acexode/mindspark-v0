"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MAX_HISTORY_TURNS } from "@/features/tutor/server/request";
import type { TutorMode, TutorSurface } from "@/lib/domain/tutor/fallback";
import { chipLabel } from "@/lib/domain/tutor/suggestions";
import { getSkill } from "@/lib/domain/skills/catalogue";
import { parseSlashCommand, tutorPalette, type PaletteMatch } from "@/lib/domain/skills/palette";
import type { SelectionInput } from "@/lib/domain/skills/selection";
import type { SkillLevel } from "@/lib/domain/skills/types";
import { LimitNotice } from "@/components/ui/limit-notice";
import { TutorComposer } from "./tutor-composer";
import { TutorMessages } from "./tutor-messages";
import { TutorModeSwitch } from "./tutor-mode-switch";
import { useCurriculum } from "@/components/layout/curriculum-context";
import { chipsFor, composerPlaceholder, useTutorLevel, type TutorChip } from "./tutor-tone";
import { useTutorChat } from "./use-tutor-chat";

export interface AskTutorScope {
  subjectName?: string;
  subtopicId?: string;
  topicId?: string;
  surface: Exclude<TutorSurface, "general">;
  /** Present on question surfaces; the server grades it, the client never sees the key. */
  question?: { id: string; answer: { optionId?: string; optionIds?: string[]; value?: string } };
  /** The fix-it pathway: the misconception the student is working on, so the tutor can address it directly. */
  misconceptionId?: string;
}

/** Something to do as the panel opens: send a message, start a skill, or attach a highlighted passage. */
export interface TutorLaunch {
  prompt?: string;
  mode?: TutorMode;
  quiz?: boolean;
  skill?: string;
  selection?: SelectionInput;
  /** Attach the selection to the message box and wait for the student to type. */
  attach?: boolean;
  /** A new nonce acts again. */
  nonce: number;
}

interface AskTutorPanelProps {
  scope: AskTutorScope;
  /** "compact" fits the drawer and question cards; "page" is the full tutor notebook. */
  variant?: "compact" | "page";
  /** Where "Open full tutor" goes; omitted when there is no subtopic to preselect. */
  fullTutorHref?: string;
  autoSend?: TutorLaunch;
  /** Page variant: what to show before the first message (usually starters built from objectives). */
  renderEmpty?: (ask: (chip: TutorChip) => void) => ReactNode;
  /** Lesson-specific opening questions; replaced by fresh follow-ups after every tutor reply. */
  suggestions?: string[];
  /** Turns on the "/" skills palette: the student's skill level, and lesson skills ready for this unit. */
  skills?: { level: SkillLevel; open?: Array<{ id: string; href: string }> };
  /** Compact variant: the line shown before the first message, when the default does not fit the place. */
  emptyText?: string;
}

const STUCK = "I'm stuck. Can you ask me an easier question?";

export function AskTutorPanel({ scope, variant = "compact", fullTutorHref, autoSend, renderEmpty, suggestions, skills, emptyText }: AskTutorPanelProps) {
  const router = useRouter();
  const level = useTutorLevel();
  const curriculum = useCurriculum();
  const casual = level !== "undergraduate";
  const isPage = variant === "page";
  const isQuestion = Boolean(scope.question);
  const [input, setInput] = useState("");
  const [attached, setAttached] = useState<SelectionInput | null>(null);
  /** Follow-up questions written after the latest reply; null until ready, "loading" while the model writes them. */
  const [followUps, setFollowUps] = useState<string[] | "loading" | null>(null);
  const followUpRun = useRef(0);
  const sentNonce = useRef<number | null>(null);
  const chat = useTutorChat(scope, loadFollowUps);
  const { messages, pending, mode, awaitingAnswer } = chat;
  const activeSkill = chat.activeSkillId ? getSkill(chat.activeSkillId) : null;
  const socratic = activeSkill?.id === "socrates";
  const palette = useMemo(() => (skills ? tutorPalette(skills.level, skills.open) : []), [skills]);

  /** Asks the server for next questions based on the conversation; a stale answer from an older turn is ignored. */
  function loadFollowUps(turns: Array<{ role: "student" | "tutor"; text: string }>) {
    const run = ++followUpRun.current;
    setFollowUps("loading");
    fetch("/api/v1/tutor/suggestions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ subjectName: scope.subjectName, subtopicId: scope.subtopicId, topicId: scope.topicId, history: turns.slice(-MAX_HISTORY_TURNS) }),
    })
      .then((r) => (r.ok ? r.json() : { questions: [] }))
      .then((data: { questions?: string[] }) => {
        if (run === followUpRun.current) setFollowUps(Array.isArray(data.questions) && data.questions.length > 0 ? data.questions : null);
      })
      .catch(() => {
        if (run === followUpRun.current) setFollowUps(null);
      });
  }

  function send(text: string, options: Parameters<typeof chat.send>[1] = {}) {
    followUpRun.current++;
    setFollowUps(null);
    return chat.send(text, options);
  }

  function runSkill(skillId: string, rest = "", selection?: SelectionInput) {
    const skill = getSkill(skillId);
    if (!skill) return;
    followUpRun.current++;
    setFollowUps(null);
    setAttached(null);
    chat.runSkill(skill, rest, selection ?? attached ?? undefined);
  }

  function chooseSkill(match: PaletteMatch, how: "run" | "insert") {
    if (match.action === "open" && match.href) {
      setInput("");
      router.push(match.href as Route);
    } else if (how === "insert") {
      setInput(`${match.skill.command} `);
    } else {
      setInput("");
      runSkill(match.skill.id);
    }
  }

  const ask = (chip: TutorChip) => send(chip.prompt, { mode: chip.mode, quiz: chip.quiz });

  useEffect(() => {
    if (!autoSend || sentNonce.current === autoSend.nonce) return;
    sentNonce.current = autoSend.nonce;
    if (autoSend.skill) runSkill(autoSend.skill, autoSend.prompt, autoSend.selection);
    else if (autoSend.attach && autoSend.selection) setAttached(autoSend.selection);
    else if (autoSend.prompt) send(autoSend.prompt, { mode: autoSend.mode, quiz: autoSend.quiz, selection: autoSend.selection });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSend?.nonce]);

  function submit() {
    const command = palette.length > 0 ? parseSlashCommand(input) : null;
    const entry = command && palette.find((e) => e.skill.id === command.skill.id);
    if (command && entry) {
      setInput("");
      if (entry.action === "open" && entry.href) router.push(entry.href as Route);
      else runSkill(entry.skill.id, command.rest);
      return;
    }
    const sent = send(input, { mode: awaitingAnswer ? "check-my-thinking" : mode, selection: attached ?? undefined });
    if (sent) {
      setInput("");
      setAttached(null);
    }
  }

  const dynamic = Array.isArray(followUps) ? followUps : messages.length === 0 ? suggestions : undefined;
  const chips: TutorChip[] =
    dynamic && dynamic.length > 0
      ? dynamic.map((q) => ({ label: chipLabel(q), prompt: q, mode: "explain" as const }))
      : chipsFor(level, isQuestion ? "question" : "lesson", curriculum);
  const writingFollowUps = followUps === "loading" && !pending;
  // A used-up allowance is said once, below the conversation, and is not an outage.
  const limited = messages.find((m) => m.limited)?.limited;
  const offline = !limited && messages.some((m) => m.source === "fallback" && !m.skillState && !m.limited);
  const inputId = `ask-tutor-${variant}-${scope.question?.id ?? scope.subtopicId ?? scope.topicId}`;
  const hasPalette = palette.length > 0;

  const empty =
    isPage && renderEmpty ? (
      renderEmpty(ask)
    ) : (
      <p className="ask-tutor-empty">
        {emptyText ??
          (casual
          ? isQuestion
            ? "Stuck on this one? Tell me what confused you — I've got you. 🙌"
            : "Ask me anything about this topic. No such thing as a silly question. ✨"
          : isQuestion
            ? "Ask about this question and your answer."
            : "Ask a question about this unit.")}
        {hasPalette && <span className="ask-tutor-empty__slash"> Type / for skills like Socrates.</span>}
      </p>
    );

  const placeholder = composerPlaceholder({ skill: activeSkill?.dialogue?.placeholder, awaitingAnswer, hasPalette, casual });

  let trailing: ReactNode = null;
  if (socratic) {
    trailing = (
      <button type="button" className="secondary-action" disabled={pending || messages.length === 0} onClick={() => send(STUCK)}>
        I&apos;m stuck
      </button>
    );
  } else if (awaitingAnswer) {
    trailing = (
      <button type="button" className="secondary-action" disabled={pending} onClick={() => send("I give up. What is the answer? Please explain it.", { mode: "explain" })}>
        {casual ? "Show me the answer 👀" : "Show the answer"}
      </button>
    );
  } else if (!isPage && mode === "hint" && messages.length > 0) {
    trailing = (
      <button type="button" className="secondary-action" disabled={pending} onClick={() => send("Please explain it fully.", { mode: "explain" })}>
        {casual ? "Just explain it 🙏" : "Explain fully"}
      </button>
    );
  }

  return (
    <div className={`ask-tutor ${isPage ? "is-page" : ""}`}>
      <TutorMessages messages={messages} pending={pending} empty={empty} showSpeaker={isPage} onTrySkill={(id) => runSkill(id)} />

      {limited && <LimitNotice kind={limited} surface="tutor" className="ask-tutor-limit" />}
      {offline && (
        <p className="ask-tutor-note" role="note">
          The AI tutor isn&apos;t reachable right now, so you&apos;re getting basic guidance.
        </p>
      )}

      <div className="ask-tutor-dock">
        {!activeSkill && (!isPage || messages.length > 0) && (
          <div className="ask-tutor-chips" role="group" aria-label="Quick questions">
            {writingFollowUps ? (
              <span className="ask-tutor-note" role="status">
                Thinking of follow-up questions…
              </span>
            ) : (
              chips.map((chip) => (
                <button key={chip.prompt} type="button" className="tutor-chip" title={chip.prompt} disabled={pending} onClick={() => ask(chip)}>
                  {chip.label}
                </button>
              ))
            )}
          </div>
        )}

        <TutorComposer
          inputId={inputId}
          input={input}
          onInput={setInput}
          onSubmit={submit}
          label={awaitingAnswer || socratic ? "Your answer" : "Your question"}
          placeholder={placeholder}
          submitLabel={socratic ? "Reply" : awaitingAnswer ? "Check my answer" : "Ask"}
          pending={pending}
          palette={palette}
          onChooseSkill={chooseSkill}
          activeSkill={activeSkill}
          onLeaveSkill={chat.leaveSkill}
          attachedQuote={attached?.text ?? null}
          onDetachQuote={() => setAttached(null)}
          leading={isPage && !awaitingAnswer && !activeSkill ? <TutorModeSwitch value={mode} onChange={chat.setMode} disabled={pending} /> : null}
          trailing={
            <>
              {trailing}
              {fullTutorHref && (
                <Link className="ask-tutor-full" href={fullTutorHref as Route}>
                  Open full tutor →
                </Link>
              )}
            </>
          }
        />
      </div>
    </div>
  );
}
