"use client";

import { useRef, useState, useTransition } from "react";
import { CheckCircle, Plus, Warning } from "@phosphor-icons/react";
import { listWords } from "@/lib/domain/schools/staff-rules";
import { LIMITS, schemeErrors, schemesProblem, type SchemeErrors } from "@/lib/domain/school-results/scheme";
import type { ResultScheme } from "@/lib/domain/school-results/types";
import { saveMarking } from "../../server/results-actions";
import { SchemeFields } from "./scheme-fields";

interface Props {
  schoolId: string;
  schemes: ResultScheme[];
  suggested: boolean;
  levels: Array<{ id: string; name: string }>;
  uncovered: string[];
  started: string[];
}

/** How the school marks, one group of classes after another. Nothing changes until it is saved. */
export function SchemesForm({ schoolId, schemes, suggested, levels, uncovered, started }: Props) {
  const [drafts, setDrafts] = useState(schemes);
  const [errors, setErrors] = useState<SchemeErrors[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ kept: string[] } | null>(null);
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const count = useRef(0);
  const newKey = () => `new-${(count.current += 1)}`;

  const change = (next: ResultScheme[]) => {
    setDrafts(next);
    setSaved(null);
  };
  const show = (found: SchemeErrors[]) => {
    setErrors(found);
    setProblem("Some lines need another look. They are marked in red.");
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  };
  function save() {
    setSaved(null);
    setProblem(null);
    setErrors([]);
    const found = drafts.map((d) => schemeErrors(d, levels.map((l) => l.id)));
    if (found.some((e) => Object.keys(e).length > 0)) return show(found);
    const clash = schemesProblem(drafts, (id) => levels.find((l) => l.id === id)?.name ?? id);
    if (clash) return setProblem(clash);
    start(async () => {
      const done = await saveMarking(schoolId, drafts).catch(() => ({ ok: false as const, message: "That didn't reach us. Check your connection and try again." }));
      if (done.ok) {
        setDrafts(done.schemes);
        setSaved({ kept: done.kept });
      } else if ("errors" in done && done.errors) show(done.errors);
      else setProblem(done.message);
    });
  }
  const free = levels.filter((l) => !drafts.some((d) => d.levels.includes(l.id)));
  const add = () => {
    const last = drafts.at(-1);
    change([
      ...drafts,
      {
        id: newKey(),
        name: "",
        levels: free.map((l) => l.id),
        parts: (last?.parts ?? []).map((p) => ({ ...p, key: newKey() })),
        bands: (last?.bands ?? []).map((b) => ({ ...b })),
        positions: last?.positions ?? false,
        comparisons: last?.comparisons ?? true,
        ratings: (last?.ratings ?? []).map((r) => ({ ...r, key: newKey() })),
        ...(last?.ratingGroups ? { ratingGroups: last.ratingGroups } : {}),
        ...(last?.earlierTerms ? { earlierTerms: true } : {}),
        ...(last?.overall ? { overall: true } : {}),
      },
    ]);
  };
  return (
    <form
      ref={form}
      className="res-schemes"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {suggested && !saved && <p className="res-note">This is what most schools use. Change what is different at yours, then save it. Teachers can enter marks after that.</p>}
      {!suggested && uncovered.length > 0 && !saved && (
        <p className="banner banner--warning">
          <Warning size={18} aria-hidden /> No group covers {listWords(uncovered)} yet, so their teachers can&apos;t enter results.
        </p>
      )}
      {started.length > 0 && <p className="res-note">{listWords(started)} already {started.length === 1 ? "has" : "have"} marks this term and {started.length === 1 ? "keeps" : "keep"} the marking {started.length === 1 ? "it" : "they"} started with. A change here reaches {started.length === 1 ? "it" : "them"} next term.</p>}
      {drafts.map((d, i) => (
        <SchemeFields
          key={d.id}
          draft={d}
          levels={levels}
          taken={drafts.filter((x) => x !== d).flatMap((x) => x.levels)}
          errors={errors[i] ?? {}}
          only={drafts.length === 1}
          newKey={newKey}
          onChange={(next) => change(drafts.map((x, j) => (j === i ? next : x)))}
          onRemove={() => change(drafts.filter((_, j) => j !== i))}
        />
      ))}
      {drafts.length < LIMITS.schemes && (
        <button type="button" className="btn btn--ghost res-add" onClick={add}>
          <Plus size={16} weight="bold" aria-hidden /> Mark some classes another way
        </button>
      )}
      <div className="sl-bar">
        <p role="status">
          {problem ? (
            <span className="field__error">{problem}</span>
          ) : saved ? (
            <span className="tch-saved">
              <CheckCircle size={18} weight="fill" aria-hidden /> Saved.{" "}
              {saved.kept.length > 0 ? `${listWords(saved.kept)} already ${saved.kept.length === 1 ? "has" : "have"} marks and ${saved.kept.length === 1 ? "keeps" : "keep"} the old marking this term.` : "Teachers can enter marks this way from now on."}
            </span>
          ) : (
            "Report cards already published never change."
          )}
        </p>
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
