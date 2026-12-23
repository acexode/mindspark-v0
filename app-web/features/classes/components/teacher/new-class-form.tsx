"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { Warning } from "@phosphor-icons/react";
import { createClass, type FormState } from "@/features/classes/server/teacher-actions";
import { classLevelName } from "@/lib/domain/classes/labels";
import { LIMITS } from "@/lib/domain/classes/words";
import type { SubjectChoice } from "@/lib/server/classes/bank";

interface Props {
  groups: Array<{ name: string; levels: string[] }>;
  /** Subjects with enough reviewed questions, by class level. */
  subjects: Record<string, SubjectChoice[]>;
}

const INITIAL: FormState = {};
const MANY = 12;

export function NewClassForm({ groups, subjects }: Props) {
  const [state, action, pending] = useActionState(createClass, INITIAL);
  // All kept here: React clears a form after an action, which would lose what was typed when there is a mistake.
  const [name, setName] = useState("");
  const [level, setLevel] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [filter, setFilter] = useState("");
  const offered = useMemo(() => subjects[level] ?? [], [subjects, level]);
  const shown = offered.filter((s) => chosen.has(s.id) || s.name.toLowerCase().includes(filter.trim().toLowerCase()));

  const pickLevel = (next: string) => {
    setLevel(next);
    const still = new Set((subjects[next] ?? []).map((s) => s.id));
    setChosen((now) => new Set([...now].filter((id) => still.has(id))));
  };
  const toggle = (id: string) =>
    setChosen((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <form action={action} className="tch-form">
      <div className="field">
        <label className="field__label" htmlFor="class-name">
          Class name
        </label>
        <input id="class-name" name="name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={LIMITS.className} placeholder="SS2 Gold" autoComplete="off" required aria-describedby="class-name-hint" />
        <p className="field__hint" id="class-name-hint">
          What your students call it. They see this name.
        </p>
      </div>

      <fieldset className="tch-form__set">
        <legend className="field__label">Level</legend>
        <input type="hidden" name="classLevel" value={level} />
        {groups.map((group) => (
          <div key={group.name} className="tch-levels">
            <span className="tch-levels__group">{group.name}</span>
            <div>
              {group.levels.map((l) => (
                <label key={l} className="tch-pick">
                  <input type="radio" name="level-choice" value={l} checked={level === l} onChange={() => pickLevel(l)} />
                  <span>{classLevelName(l)}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </fieldset>

      <fieldset className="tch-form__set">
        <legend className="field__label">{level.startsWith("Year") ? "Courses" : "Subjects"} you teach them</legend>
        {[...chosen].map((id) => (
          <input key={id} type="hidden" name="subject" value={id} />
        ))}
        {level === "" ? (
          <p className="field__hint">Choose the level first, and we&apos;ll list what you can test.</p>
        ) : (
          <>
            {offered.length > MANY && (
              <input className="input tch-form__filter" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find a course" aria-label="Find a course" />
            )}
            <div className="tch-picks">
              {shown.map((s) => (
                <label key={s.id} className="tch-pick">
                  <input type="checkbox" checked={chosen.has(s.id)} onChange={() => toggle(s.id)} />
                  <span>{s.name}</span>
                </label>
              ))}
            </div>
            {shown.length === 0 && <p className="field__hint">{offered.length === 0 ? "No subject has enough reviewed questions for this level yet." : "No course has that name."}</p>}
            {offered.length > 0 && <p className="field__hint">Only subjects with enough reviewed questions for {classLevelName(level)} are listed.</p>}
          </>
        )}
      </fieldset>

      {state.error && (
        <p className="banner banner--error" role="alert">
          <Warning size={18} aria-hidden /> {state.error}
        </p>
      )}
      <div className="tch-form__actions">
        <button type="submit" className="btn btn--primary btn--lg" disabled={pending}>
          {pending ? "Making the class…" : "Make the class"}
        </button>
        <Link href="/teach" className="btn btn--ghost btn--lg">
          Cancel
        </Link>
      </div>
    </form>
  );
}
