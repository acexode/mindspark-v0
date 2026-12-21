"use client";

import { useEffect } from "react";
import { ArrowSquareOut } from "@phosphor-icons/react";
import { paletteTag, type PaletteMatch } from "@/lib/domain/skills/palette";
import { SkillIcon } from "@/features/skills/components/skill-icon";
import type { SlashPalette } from "./use-slash-palette";

export function paletteOptionId(listId: string, skillId: string): string {
  return `${listId}-${skillId}`;
}

/**
 * The listbox half of the slash palette. Focus stays in the composer (the
 * textbox owns the listbox through aria-controls and aria-activedescendant), so
 * typing keeps filtering while the arrow keys move the highlight.
 */
export function SlashPaletteList({
  id,
  palette,
  onChoose,
}: {
  id: string;
  palette: SlashPalette;
  onChoose: (match: PaletteMatch, how: "run" | "insert") => void;
}) {
  const activeId = palette.flat[palette.activeIndex] ? paletteOptionId(id, palette.flat[palette.activeIndex].skill.id) : null;

  useEffect(() => {
    if (!activeId) return;
    document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
  }, [activeId]);

  let index = -1;
  return (
    <div className="slash-palette" data-empty={palette.flat.length === 0 || undefined}>
      <div className="slash-palette__head">
        <span className="slash-palette__title">Skills</span>
        <span className="slash-palette__query" aria-hidden>
          /{palette.query}
          <i />
        </span>
      </div>
      <div id={id} role="listbox" aria-label="Skills" className="slash-palette__list">
        {palette.groups.map((group) => (
          <div key={group.category} role="group" aria-labelledby={`${id}-${group.category}`} className="slash-palette__group">
            <p id={`${id}-${group.category}`} className="slash-palette__label" role="presentation">
              {group.name}
            </p>
            {group.entries.map((match) => {
              index += 1;
              const optionIndex = index;
              const selected = optionIndex === palette.activeIndex;
              const tag = paletteTag(match);
              return (
                <div
                  key={match.skill.id}
                  id={paletteOptionId(id, match.skill.id)}
                  role="option"
                  aria-selected={selected}
                  className="slash-option"
                  onPointerMove={() => !selected && palette.setActiveIndex(optionIndex)}
                  // Keeps focus (and the caret) in the composer.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onChoose(match, "run")}
                >
                  <span className="slash-option__icon">
                    <SkillIcon name={match.skill.icon} size={18} weight="duotone" />
                  </span>
                  <span className="slash-option__text">
                    <span className="slash-option__name">
                      {match.skill.name}
                      {match.action === "open" && <ArrowSquareOut size={13} aria-label="opens its page" className="slash-option__opens" />}
                    </span>
                    <span className="slash-option__summary">{match.skill.summary}</span>
                  </span>
                  <span className="slash-option__meta">
                    <code className="slash-option__cmd">{match.matched}</code>
                    {tag && (
                      <span className="slash-option__tag" data-tag={tag === "Needs internet" ? "online" : "offline"}>
                        {tag}
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
        {palette.flat.length === 0 && (
          <p className="slash-palette__none" role="presentation">
            No skill called <code>/{palette.query}</code>. Press Esc to send it as a message.
          </p>
        )}
      </div>
      <p className="slash-palette__keys" aria-hidden>
        <span>
          <kbd>↑</kbd>
          <kbd>↓</kbd> move
        </span>
        <span>
          <kbd>Enter</kbd> use
        </span>
        <span>
          <kbd>Tab</kbd> add a message
        </span>
        <span>
          <kbd>Esc</kbd> close
        </span>
      </p>
    </div>
  );
}
