"use client";

import { useId, useRef, type ReactNode } from "react";
import { Quotes, X } from "@phosphor-icons/react";
import { MAX_MESSAGE_CHARS } from "@/features/tutor/server/request";
import type { PaletteEntry, PaletteMatch } from "@/lib/domain/skills/palette";
import type { SkillDefinition } from "@/lib/domain/skills/types";
import { SkillIcon } from "@/features/skills/components/skill-icon";
import { SlashPaletteList, paletteOptionId } from "@/features/skills/palette/slash-palette";
import { useSlashPalette } from "@/features/skills/palette/use-slash-palette";

interface TutorComposerProps {
  inputId: string;
  input: string;
  onInput: (value: string) => void;
  onSubmit: () => void;
  placeholder: string;
  label: string;
  submitLabel: string;
  pending: boolean;
  /** Skills offered by typing "/"; empty hides the palette. */
  palette: readonly PaletteEntry[];
  onChooseSkill: (match: PaletteMatch, how: "run" | "insert") => void;
  activeSkill: SkillDefinition | null;
  onLeaveSkill: () => void;
  attachedQuote: string | null;
  onDetachQuote: () => void;
  /** Laid out before "Ask" (the mode switch). */
  leading?: ReactNode;
  /** Laid out after "Ask" (secondary buttons, the full tutor link). */
  trailing?: ReactNode;
}

/**
 * The tutor's message box. Typing "/" opens the skills palette above it; the
 * textarea keeps focus and owns the listbox (aria-controls and
 * aria-activedescendant), which is the combobox pattern for a multi-line box.
 */
export function TutorComposer(props: TutorComposerProps) {
  const { inputId, input, onInput, onSubmit, pending, activeSkill, attachedQuote } = props;
  const listId = useId();
  const hintId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const palette = useSlashPalette(input, props.palette, props.onChooseSkill);
  const active = palette.open ? palette.flat[palette.activeIndex] : undefined;

  function openPalette() {
    onInput("/");
    textareaRef.current?.focus();
  }

  return (
    <form
      className="ask-tutor-compose"
      data-palette={palette.open || undefined}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {palette.open && <SlashPaletteList id={listId} palette={palette} onChoose={props.onChooseSkill} />}

      {(activeSkill || attachedQuote) && (
        <div className="compose-context">
          {activeSkill && (
            <span className="compose-skill">
              <SkillIcon name={activeSkill.icon} size={15} weight="duotone" />
              <span>{activeSkill.name}</span>
              <button type="button" onClick={props.onLeaveSkill} aria-label={`Stop ${activeSkill.name}`} title="Back to normal questions">
                <X size={12} weight="bold" aria-hidden />
              </button>
            </span>
          )}
          {attachedQuote && (
            <span className="compose-quote">
              <Quotes size={13} weight="fill" aria-hidden />
              <span className="compose-quote__text">{attachedQuote}</span>
              <button type="button" onClick={props.onDetachQuote} aria-label="Remove the highlighted passage">
                <X size={12} weight="bold" aria-hidden />
              </button>
            </span>
          )}
        </div>
      )}

      <label className="sr-only" htmlFor={inputId}>
        {props.label}
      </label>
      <textarea
        ref={textareaRef}
        id={inputId}
        rows={2}
        maxLength={MAX_MESSAGE_CHARS}
        value={input}
        placeholder={props.placeholder}
        aria-autocomplete={props.palette.length > 0 ? "list" : undefined}
        aria-controls={palette.open ? listId : undefined}
        aria-activedescendant={active ? paletteOptionId(listId, active.skill.id) : undefined}
        aria-describedby={props.palette.length > 0 ? hintId : undefined}
        onChange={(e) => onInput(e.target.value)}
        onKeyDown={(e) => {
          if (palette.onKeyDown(e)) return;
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSubmit();
          }
        }}
      />
      {props.palette.length > 0 && (
        <>
          <span id={hintId} className="sr-only">
            Type a slash to choose a skill.
          </span>
          <span className="sr-only" role="status">
            {palette.open ? `${palette.flat.length} ${palette.flat.length === 1 ? "skill" : "skills"}. Up and down arrows to move, Enter to use.` : ""}
          </span>
        </>
      )}
      <div className="ask-tutor-actions">
        {props.palette.length > 0 && (
          <button type="button" className="compose-slash" onClick={openPalette} disabled={pending} aria-label="Show skills" title="Skills: type /">
            <kbd aria-hidden>/</kbd>
            <span>Skills</span>
          </button>
        )}
        {props.leading}
        <button type="submit" className="primary-action" disabled={pending || input.trim().length === 0 || palette.open}>
          {props.submitLabel}
        </button>
        {props.trailing}
      </div>
    </form>
  );
}
