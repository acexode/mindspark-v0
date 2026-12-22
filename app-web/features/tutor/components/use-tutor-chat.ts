"use client";

import { useRef, useState, useTransition } from "react";
import { MAX_HISTORY_TURNS, MAX_MESSAGE_CHARS } from "@/features/tutor/server/request";
import type { TutorMode } from "@/lib/domain/tutor/fallback";
import { defaultModeFor } from "@/lib/domain/tutor/prompt";
import { dialogueSkill } from "@/lib/domain/skills/dialogue";
import type { SkillDefinition } from "@/lib/domain/skills/types";
import type { SelectionInput } from "@/lib/domain/skills/selection";
import { freshLinks } from "@/lib/domain/tutor/aside-links";
import { streamReply } from "./stream-reply";
import type { TutorMessage } from "./tutor-messages";
import type { AskTutorScope } from "./ask-tutor-panel";

export interface SendOptions {
  mode?: TutorMode;
  /** The tutor replies with a question, so the next thing the student types is an answer. */
  quiz?: boolean;
  /** A dialogue skill for this turn; defaults to the one that is on. */
  skill?: string;
  /** This turn starts the skill: shown as a "skill started" row rather than a bubble. */
  skillStart?: boolean;
  selection?: SelectionInput;
}

function endsWithQuestion(text: string): boolean {
  return /\?[\s"'”’)*_]*$/.test(text.trim());
}

/**
 * The tutor conversation: messages, the mode, the dialogue skill that is on, and
 * sending a turn to the streaming route. Follow-up suggestions are asked for by
 * the caller through `onReply`, so this stays about the conversation itself.
 */
export function useTutorChat(scope: AskTutorScope, onReply: (turns: Array<{ role: "student" | "tutor"; text: string }>) => void) {
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [mode, setMode] = useState<TutorMode>(defaultModeFor(scope.surface));
  const [awaitingAnswer, setAwaitingAnswer] = useState(false);
  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const messagesRef = useRef<TutorMessage[]>([]);
  const activeSkillRef = useRef<string | null>(null);
  /** Tutor replies since the skill started: orders Socrates' offline questions. */
  const skillTurnRef = useRef(0);
  messagesRef.current = messages;
  activeSkillRef.current = activeSkillId;

  function setSkill(id: string | null) {
    activeSkillRef.current = id;
    skillTurnRef.current = 0;
    setActiveSkillId(id);
  }

  function send(text: string, options: SendOptions = {}): boolean {
    const typed = text.trim().slice(0, MAX_MESSAGE_CHARS);
    const skill = dialogueSkill(options.skill ?? activeSkillRef.current ?? undefined);
    if ((!typed && !(options.skillStart && skill)) || pending) return false;

    const sendMode = skill?.dialogue.mode ?? options.mode ?? mode;
    const history = messagesRef.current.slice(-MAX_HISTORY_TURNS).map(({ role, text: t }) => ({ role, text: t }));
    const shown = typed || skill?.dialogue.opener || "";
    const turn = skillTurnRef.current;
    setMessages((m) => [
      ...m,
      { role: "student", text: shown, skill: skill?.id, skillStart: options.skillStart, typed: Boolean(typed), quote: options.selection?.text },
    ]);
    if (!skill && sendMode !== "check-my-thinking") setMode(sendMode);
    setAwaitingAnswer(Boolean(options.quiz));

    startTransition(async () => {
      let replyStarted = false;
      let finalText = "";
      let note: string | undefined;
      const { source, skillState, limited, links } = await streamReply(
        {
          subjectName: scope.subjectName,
          subtopicId: scope.subtopicId,
          topicId: scope.topicId,
          surface: scope.surface,
          mode: sendMode,
          // A skill started without typing lets the server use the skill's own opener.
          userMessage: typed || undefined,
          history,
          questionId: scope.question?.id,
          misconceptionId: scope.misconceptionId,
          studentAnswer: scope.question?.answer,
          skill: skill?.id,
          skillTurn: skill ? turn : undefined,
          selection: options.selection,
        },
        (reply) => {
          // Decide here, not inside the updater: React runs updaters later, when the flag would already have flipped.
          const firstChunk = !replyStarted;
          replyStarted = true;
          finalText = reply;
          setMessages((m) => (firstChunk ? [...m, { role: "tutor", text: reply }] : [...m.slice(0, -1), { role: "tutor", text: reply }]));
        },
        (value) => {
          note = value;
        },
      );
      setMessages((m) => {
        const shown = new Set(m.flatMap((msg) => msg.links ?? []).map((l) => l.href));
        const fresh = freshLinks(links ?? [], shown);
        return [...m.slice(0, -1), { ...m[m.length - 1], source, note, limited, skill: skill?.id, skillState, turn: skill ? turn + 1 : undefined, links: fresh.length > 0 ? fresh : undefined }];
      });
      if (skill) {
        skillTurnRef.current = turn + 1;
        if (skill.dialogue.span === "once" && activeSkillRef.current === skill.id) setSkill(null);
      }
      setAwaitingAnswer(Boolean(options.quiz) || (source !== "scope" && endsWithQuestion(finalText)));
      if (!skill && source !== "scope" && source !== "fallback" && finalText && !scope.question) {
        onReply([...history, { role: "student" as const, text: shown }, { role: "tutor" as const, text: finalText }]);
      }
    });
    return true;
  }

  /**
   * Starts a dialogue skill. One that works on the lesson begins at once; one that
   * needs the student's own words (a hint, a check) waits for them to type.
   */
  function runSkill(skill: SkillDefinition, rest = "", selection?: SelectionInput) {
    if (!skill.dialogue || pending) return;
    setSkill(skill.id);
    const needsText = !rest && !selection && !skill.inputs.includes("subtopic");
    if (!needsText) send(rest, { skill: skill.id, skillStart: true, selection });
  }

  return { messages, pending, mode, setMode, awaitingAnswer, activeSkillId, leaveSkill: () => setSkill(null), send, runSkill };
}
