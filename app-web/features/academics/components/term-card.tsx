"use client";

import { useState } from "react";
import { Plus, Trash, X } from "@phosphor-icons/react";
import { termLabel } from "@/lib/domain/academic-planning/terms";
import { classLevelName } from "@/lib/domain/classes/labels";
import { classLadder } from "@/lib/domain/student/curriculum";
import type { SchoolTerm, TermScore } from "@/lib/domain/academic-planning/types";
import type { StudentSubjectOption } from "@/lib/server/academics/results";

interface Props {
  term: SchoolTerm;
  subjects: StudentSubjectOption[];
  average: number | null;
  /** The school has published this term, so its marks are the ones that count. */
  published?: boolean;
  onChange: (change: (t: SchoolTerm) => SchoolTerm) => void;
  onRemove: () => void;
}

function parseScore(text: string): number | null {
  if (text.trim() === "") return null;
  const n = Number(text);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n * 10) / 10)) : null;
}

export function TermCard({ term, subjects, average, published, onChange, onRemove }: Props) {
  const [confirming, setConfirming] = useState(false);
  const label = termLabel(term);
  const setRow = (i: number, change: Partial<TermScore>) => onChange((t) => ({ ...t, results: t.results.map((r, j) => (j === i ? { ...r, ...change } : r)) }));
  const present = new Set(term.results.flatMap((r) => (r.subjectId ? [r.subjectId] : [])));
  const options = subjects.filter((s) => !present.has(s.subjectId));
  const filled = term.results.filter((r) => r.score !== null).length;

  return (
    <article className="acad-semester card" aria-label={label}>
      <header className="acad-semester__head">
        <div className="acad-semester__when">
          <label className="sr-only" htmlFor={`${term.id}-class`}>Class</label>
          <select id={`${term.id}-class`} className="select select--quiet" value={term.classLevel} onChange={(e) => onChange((t) => ({ ...t, classLevel: e.target.value }))}>
            {classLadder(term.classLevel).map((c) => (
              <option key={c} value={c}>{classLevelName(c)}</option>
            ))}
          </select>
          <label className="sr-only" htmlFor={`${term.id}-term`}>Term</label>
          <select id={`${term.id}-term`} className="select select--quiet" value={term.term} onChange={(e) => onChange((t) => ({ ...t, term: Number(e.target.value) as 1 | 2 | 3 }))}>
            <option value={1}>First term</option>
            <option value={2}>Second term</option>
            <option value={3}>Third term</option>
          </select>
        </div>
        <div className="acad-semester__stats">
          <span>
            <b className="num">{average === null ? "–" : `${average}%`}</b> average
          </span>
          <span>
            <b className="num">{filled}</b> of {term.results.length} scored
          </span>
          {confirming ? (
            <span className="acad-confirm">
              <span>Remove this term?</span>
              <button type="button" className="btn btn--danger btn--sm" onClick={onRemove}>Remove</button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirming(false)}>Keep</button>
            </span>
          ) : (
            <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Remove ${label}`} onClick={() => setConfirming(true)}>
              <Trash size={18} aria-hidden />
            </button>
          )}
        </div>
      </header>

      {published && <p className="acad-published">Your school has published this term, so its marks are used in your average instead of these.</p>}
      {term.results.length > 0 && (
        <ul className="acad-scores" aria-label={`Scores in ${label}`}>
          {term.results.map((r, i) => (
            <li key={`${r.subjectId ?? "free"}-${i}`} className="acad-score">
              {r.subjectId ? (
                <label className="acad-score__name" htmlFor={`${term.id}-s${i}`}>{r.name}</label>
              ) : (
                <input className="input input--sm acad-score__name" aria-label="Subject name" maxLength={80} value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} onBlur={(e) => !e.target.value.trim() && setRow(i, { name: "Other subject" })} />
              )}
              <span className="acad-score__field">
                <input
                  id={`${term.id}-s${i}`}
                  className="input input--sm acad-units"
                  inputMode="decimal"
                  placeholder="–"
                  aria-label={r.subjectId ? undefined : `Score for ${r.name}`}
                  value={r.score === null ? "" : String(r.score)}
                  onChange={(e) => setRow(i, { score: parseScore(e.target.value) })}
                />
                <span className="acad-muted" aria-hidden>/100</span>
              </span>
              <button type="button" className="btn btn--ghost btn--icon btn--sm" aria-label={`Remove ${r.name} from ${label}`} onClick={() => onChange((t) => ({ ...t, results: t.results.filter((_, j) => j !== i) }))}>
                <X size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <footer className="acad-semester__add">
        {options.length > 0 && (
          <>
            <label className="sr-only" htmlFor={`${term.id}-add`}>Add one of your subjects</label>
            <select
              id={`${term.id}-add`}
              className="select input--sm"
              value=""
              onChange={(e) => {
                const s = subjects.find((x) => x.subjectId === e.target.value);
                if (s) onChange((t) => ({ ...t, results: [...t.results, { subjectId: s.subjectId, name: s.name, score: null }] }));
              }}
            >
              <option value="">Add one of your subjects…</option>
              {options.map((s) => (
                <option key={s.subjectId} value={s.subjectId}>{s.name}</option>
              ))}
            </select>
          </>
        )}
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => onChange((t) => ({ ...t, results: [...t.results, { name: "Other subject", score: null }] }))}>
          <Plus size={16} aria-hidden /> Another subject
        </button>
      </footer>
    </article>
  );
}
