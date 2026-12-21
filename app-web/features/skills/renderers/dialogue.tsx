"use client";

import Link from "next/link";
import { ChatTeardropText, CloudSlash, Key, Quotes } from "@phosphor-icons/react";
import { getSkill } from "@/lib/domain/skills/catalogue";
import { SkillIcon } from "@/features/skills/components/skill-icon";

/**
 * The dialogue renderer (plan §4.4). The conversation itself is the tutor's;
 * these are the pieces a skill adds to it: the row that marks a skill starting,
 * Socrates' numbered questions, the note when Socrates runs from the lesson's
 * objectives, and the offline state for a skill that cannot work without a model.
 */

const HOW_IT_GOES: Record<string, string> = {
  socrates: "I'll only ask questions, one at a time, and you work it out. Answer in your own words. Tap “I'm stuck” for an easier question.",
  analogy: "One comparison with everyday life, how the parts match, and where the comparison stops working.",
  hint: "Small nudges, one step at a time. Never the whole answer.",
  "check-work": "Your working, checked for the first step that goes wrong.",
};

/** Marks where a skill began, with what it is working on. */
export function SkillStartRow({ skillId, quote, typed }: { skillId: string; quote?: string; typed?: string }) {
  const skill = getSkill(skillId);
  if (!skill) return null;
  return (
    <div className="dlg-start" data-skill={skill.id}>
      <span className="dlg-start__icon">
        <SkillIcon name={skill.icon} size={18} weight="duotone" />
      </span>
      <div className="dlg-start__body">
        <p className="dlg-start__name">
          {skill.name} <code>{skill.command}</code>
        </p>
        <p className="dlg-start__how">{HOW_IT_GOES[skill.id] ?? skill.summary}</p>
        {quote && <SelectionQuote quote={quote} />}
        {typed && <p className="dlg-start__typed">{typed}</p>}
      </div>
    </div>
  );
}

/** The passage a student highlighted, shown with their message. */
export function SelectionQuote({ quote }: { quote: string }) {
  return (
    <blockquote className="dlg-quote">
      <Quotes size={14} weight="fill" aria-hidden />
      <span>
        <span className="sr-only">From the lesson: </span>
        {quote.length > 280 ? `${quote.slice(0, 277)}…` : quote}
      </span>
    </blockquote>
  );
}

/** "Question 2" above a Socratic turn, so the exchange reads as a line of questioning. */
export function SocraticLabel({ turn }: { turn?: number }) {
  if (!turn) return null;
  return (
    <span className="dlg-label">
      <ChatTeardropText size={14} weight="fill" aria-hidden /> Question {turn}
    </span>
  );
}

/** Socrates without a model: questions come from the unit's objectives, and replies are not judged. */
export function SocraticPlanNote() {
  return (
    <p className="dlg-plan-note">
      <CloudSlash size={15} aria-hidden />
      <span>
        <strong>Offline.</strong> These questions come from this lesson&apos;s objectives. I can&apos;t judge your replies until the tutor
        is back, so check each one against the lesson.
      </span>
    </p>
  );
}

/** A skill that needs a model, when none is reachable: say so plainly and offer what still works. */
export function SkillOfflineCard({ skillId, onTry }: { skillId: string; onTry?: (skillId: string) => void }) {
  const skill = getSkill(skillId);
  const socrates = getSkill("socrates");
  return (
    <div className="dlg-offline" role="note" aria-labelledby={`dlg-offline-${skillId}`}>
      <span className="dlg-offline__art" aria-hidden>
        <CloudSlash size={26} weight="duotone" />
      </span>
      <div className="dlg-offline__body">
        <p id={`dlg-offline-${skillId}`} className="dlg-offline__title">
          {skill?.name ?? "This skill"} needs the tutor&apos;s model
        </p>
        <p className="dlg-offline__text">
          Nothing is wrong with your work. There is no model to write this right now: the local tutor isn&apos;t running on this laptop and
          no online key is saved. {socrates ? "Asking you questions still works offline." : ""}
        </p>
        <div className="dlg-offline__actions">
          {socrates && onTry && (
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => onTry(socrates.id)}>
              <SkillIcon name={socrates.icon} size={16} /> Try {socrates.name.toLowerCase()}
            </button>
          )}
          <Link className="btn btn--ghost btn--sm" href="/profile#tutor-key">
            <Key size={16} aria-hidden /> Add an online key
          </Link>
        </div>
      </div>
    </div>
  );
}
