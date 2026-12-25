"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Warning } from "@phosphor-icons/react";
import { plural } from "@/lib/domain/classes/labels";
import { markText, readMark } from "@/lib/domain/school-results/entry";
import type { Mark, Marks, ResultPart } from "@/lib/domain/school-results/types";
import { sameMark } from "@/lib/domain/school-results/work-out";
import { placeWords } from "@/lib/domain/school-results/words";
import type { CorrectionPlan, SentCorrection } from "@/lib/server/school-results/corrections";
import { correctMark, lookAtChange } from "../../server/results-actions";

interface Props {
  sheetId: string;
  studentId: string;
  name: string;
  parts: ResultPart[];
  /** On the card, then the school's others that could be added. */
  subjects: Array<{ key: string; name: string; marks: Marks | null }>;
}
const LOST = "That didn't reach us. Check your connection and try again.";

/** Putting a published mark right: type it, see everything it changes, then do it. */
export function CorrectForm({ sheetId, studentId, name, parts, subjects }: Props) {
  const id = useId();
  const router = useRouter();
  const [key, setKey] = useState("");
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [look, setLook] = useState<{ plan: CorrectionPlan; sent: SentCorrection } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string[] | null>(null);
  const subject = subjects.find((s) => s.key === key);
  const was: Record<string, Mark> = Object.fromEntries(parts.map((p) => [p.key, subject?.marks?.[p.key] ?? null]));
  const reads = parts.map((p) => ({ part: p, read: readMark(typed[p.key] ?? markText(was[p.key]), p.max) }));
  const wrong = reads.find((r) => !r.read.ok);
  const now: Record<string, Mark> = Object.fromEntries(reads.map(({ part, read }) => [part.key, read.ok ? read.mark : null]));
  const changed = !wrong && parts.some((p) => !sameMark(was[p.key], now[p.key]));

  const choose = (next: string) => {
    setKey(next);
    setTyped({});
    setLook(null);
    setError(null);
    setDone(null);
  };
  async function ask() {
    setBusy(true);
    setError(null);
    const sent = { studentId, subjectKey: key, was, marks: now };
    const got = await lookAtChange(sheetId, sent).catch(() => ({ ok: false as const, message: LOST }));
    setBusy(false);
    if (got.ok) setLook({ plan: got.plan, sent });
    else setError(got.message);
  }
  async function go() {
    if (!look) return;
    setBusy(true);
    setError(null);
    const got = await correctMark(sheetId, look.sent, look.plan.others).catch(() => ({ ok: false as const, message: LOST }));
    setBusy(false);
    if (!got.ok) {
      setLook(null);
      setError(got.message);
      return;
    }
    const said = look.plan.said;
    choose("");
    setDone(said);
    router.refresh();
  }

  const onCard = subjects.filter((s) => s.marks);
  const others = subjects.filter((s) => !s.marks);
  return (
    <div className="res-correct">
      {done && (
        <p className="banner banner--success" role="status">
          Corrected. {done.join(" ")} It is written on the report card.
        </p>
      )}
      <div className="field">
        <label className="field__label" htmlFor={`${id}s`}>
          Subject
        </label>
        <select id={`${id}s`} className="select" value={key} onChange={(e) => choose(e.target.value)}>
          <option value="">Choose the subject</option>
          <optgroup label="On the report card">
            {onCard.map((s) => (
              <option key={s.key} value={s.key}>
                {s.name}
              </option>
            ))}
          </optgroup>
          {others.length > 0 && (
            <optgroup label="Left out, to be added">
              {others.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>
      {subject && (
        <>
          <div className="res-correct__parts">
            {reads.map(({ part, read }) => (
              <div className="field" key={part.key}>
                <label className="field__label" htmlFor={`${id}${part.key}`}>
                  {part.name}, out of {part.max}
                </label>
                <input
                  id={`${id}${part.key}`}
                  className={read.ok ? "input" : "input is-error"}
                  inputMode="decimal"
                  autoComplete="off"
                  maxLength={8}
                  value={typed[part.key] ?? markText(was[part.key])}
                  aria-invalid={read.ok ? undefined : true}
                  aria-describedby={read.ok ? undefined : `${id}w`}
                  onChange={(e) => {
                    setTyped((t) => ({ ...t, [part.key]: e.target.value }));
                    setLook(null);
                  }}
                />
              </div>
            ))}
          </div>
          {wrong && !wrong.read.ok && (
            <p className="field__error" id={`${id}w`} role="alert">
              {wrong.part.name}: {wrong.read.problem}
            </p>
          )}
          {!look && (
            <button type="button" className="btn btn--primary" disabled={!changed || busy} onClick={() => void ask()}>
              {busy ? "Working it out…" : "See what this changes"}
            </button>
          )}
        </>
      )}
      {error && (
        <p className="banner banner--error" role="alert">
          <Warning size={18} aria-hidden /> {error}
        </p>
      )}
      {look && (
        <section className="res-plan" aria-labelledby={`${id}p`}>
          <h3 id={`${id}p`}>What this changes</h3>
          <p>
            <b>{look.plan.said.join(". ")}.</b>
          </p>
          <dl>
            <Change name={`${subject?.name ?? "Subject"} total`} from={total(look.plan.before)} to={total(look.plan.after)} />
            <Change name="Average" from={look.plan.before.average.toFixed(1)} to={look.plan.after.average.toFixed(1)} />
            {look.plan.after.position !== undefined && <Change name="Place in class" from={look.plan.before.position ? placeWords(look.plan.before.position) : "–"} to={placeWords(look.plan.after.position)} />}
          </dl>
          <p>
            {look.plan.others === 0 ? "Nobody else's card changes." : `${plural(look.plan.others, "other card changes", "other cards change")} too: only what is worked out from the whole class, such as its average. Nobody else's marks move.`}
            {look.plan.year && ` The average over the terms on ${name}'s report for ${look.plan.year} is worked out again.`}
          </p>
          <p>{name}&apos;s card will show the old mark, the new one and today&apos;s date. Printed copies stay as they are, so print a new one.</p>
          <div className="tch-form__actions">
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void go()}>
              {busy ? "Correcting…" : "Correct it"}
            </button>
            <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => setLook(null)}>
              Go back
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

const total = (f: CorrectionPlan["before"]) => (f.total === null ? "Not taken" : `${f.total}, ${f.grade}`);

function Change({ name, from, to }: { name: string; from: string; to: string }) {
  return (
    <div data-same={from === to || undefined}>
      <dt>{name}</dt>
      <dd>{from === to ? `${to}, no change` : <>{from} <span aria-hidden>→</span><span className="visually-hidden"> becomes </span> <b>{to}</b></>}</dd>
    </div>
  );
}
