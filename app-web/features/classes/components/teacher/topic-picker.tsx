"use client";

import { useEffect, useRef, useState } from "react";
import { CaretRight } from "@phosphor-icons/react";
import { plural } from "@/lib/domain/classes/labels";

export interface PickTopic {
  id: string;
  name: string;
  subtopics: Array<{ id: string; name: string; count: number }>;
}

interface Props {
  legend: string;
  topics: PickTopic[];
  chosen: ReadonlySet<string>;
  onChange: (next: ReadonlySet<string>) => void;
}

/** A tick box that can also say "some of these". */
function TopicBox({ all, some, label, onToggle }: { all: boolean; some: boolean; label: string; onToggle: () => void }) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = some && !all;
  }, [all, some]);
  return <input ref={box} type="checkbox" checked={all} onChange={onToggle} aria-label={label} />;
}

/** The subject's topics in course order; a whole topic in one tick, or opened to choose parts of it. */
export function TopicPicker({ legend, topics, chosen, onChange }: Props) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set(topics.length === 1 ? [topics[0]!.id] : []));
  const flip = (ids: string[], on: boolean) => {
    const next = new Set(chosen);
    for (const id of ids) if (on) next.add(id); else next.delete(id);
    onChange(next);
  };
  return (
    <fieldset className="tch-form__set">
      <legend className="field__label">{legend}</legend>
      <ul className="tch-topicpick">
        {topics.map((t) => {
          const ids = t.subtopics.map((s) => s.id);
          const on = ids.filter((id) => chosen.has(id)).length;
          const isOpen = open.has(t.id);
          return (
            <li key={t.id} data-on={on > 0 || undefined}>
              <div className="tch-topicpick__row">
                <TopicBox all={on === ids.length} some={on > 0} label={`All of ${t.name}`} onToggle={() => flip(ids, on !== ids.length)} />
                <button type="button" aria-expanded={isOpen} aria-controls={`parts-${t.id}`} onClick={() => setOpen((now) => { const next = new Set(now); if (!next.delete(t.id)) next.add(t.id); return next; })}>
                  <b>{t.name}</b>
                  <span>{on > 0 && on < ids.length ? `${on} of ${plural(ids.length, "part")}` : plural(ids.length, "part")}</span>
                  <CaretRight size={14} weight="bold" aria-hidden />
                </button>
              </div>
              <ul id={`parts-${t.id}`} hidden={!isOpen}>
                {t.subtopics.map((s) => (
                  <li key={s.id}>
                    <label>
                      <input type="checkbox" checked={chosen.has(s.id)} onChange={(e) => flip([s.id], e.target.checked)} />
                      <span>{s.name}</span>
                      <small className="num">{plural(s.count, "question")}</small>
                    </label>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
