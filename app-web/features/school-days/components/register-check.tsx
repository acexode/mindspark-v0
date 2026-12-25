"use client";

import { useId, type ReactNode, type Ref } from "react";
import type { DayMark } from "@/lib/domain/school-days/types";

interface Props {
  ref: Ref<HTMLDialogElement>;
  title: string;
  marked: ReadonlyArray<{ id: string; name: string; mark: DayMark }>;
  /** A weekend, and nobody has said the school was open yet. */
  weekend: boolean;
  /** Changes to an earlier day go in the school's record. */
  recorded: boolean;
  pending: boolean;
  error: ReactNode;
  onSave: () => void;
}

/** The last look before saving: the names, to read out loud. */
export function RegisterCheck({ ref, title, marked, weekend, recorded, pending, error, onSave }: Props) {
  const id = useId();
  const of = (mark: DayMark) => marked.filter((m) => m.mark === mark).map((m) => m.name);
  const [absent, late, here] = [of("absent"), of("late"), of("here")];
  return (
    <dialog ref={ref} className="exam-dialog tch-dialog reg-check" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {weekend && <p className="reg-check__ask">This is a weekend. Save it only if school was open.</p>}
      {absent.length + late.length === 0 ? (
        <p>All {here.length} are here, and nobody is late. Is that right?</p>
      ) : (
        <dl className="reg-names">
          <Names title="Absent" names={absent} mark="absent" />
          <Names title="Late" names={late} mark="late" />
          <div>
            <dt>Here</dt>
            <dd>{here.length}</dd>
          </div>
        </dl>
      )}
      {recorded && <p className="reg-check__note">This is an earlier day, so the school&apos;s record will show what you saved and your name.</p>}
      {error}
      <div className="exam-dialog__actions">
        <button type="button" className="btn btn--secondary" disabled={pending} onClick={(e) => e.currentTarget.closest("dialog")?.close()}>
          Go back
        </button>
        <button type="button" className="btn btn--primary" disabled={pending} onClick={onSave}>
          {pending ? "Saving…" : weekend ? "School was open, save" : "Save the register"}
        </button>
      </div>
    </dialog>
  );
}

export function Names({ title, names, mark }: { title: string; names: string[]; mark: DayMark }) {
  if (names.length === 0) return null;
  return (
    <div data-mark={mark}>
      <dt>
        {title} <b>{names.length}</b>
      </dt>
      <dd>{names.join(", ")}</dd>
    </div>
  );
}
