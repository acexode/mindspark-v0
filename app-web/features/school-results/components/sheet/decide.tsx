"use client";

import { useId, useRef, useState } from "react";
import { useAction } from "@/features/classes/components/teacher/use-action";
import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import { plural } from "@/lib/domain/classes/labels";
import { listWords } from "@/lib/domain/schools/staff-rules";
import { approveSheet, openSheetAgain, publishSheet, publishSheets } from "../../server/results-actions";

interface ApproveProps {
  sheetId: string;
  className: string;
  /** Subjects with no mark at all, which would be on nobody's card. */
  leaveOff: Array<{ key: string; name: string }>;
  noComment: number;
  noResult: string[];
  nextTermStarts: string | null;
}

/** Approving: the last look, the date the next term starts, and anything that would be missing from the cards. */
export function ApproveButton({ sheetId, className, leaveOff, noComment, noResult, nextTermStarts }: ApproveProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [day, setDay] = useState(nextTermStarts ?? "");
  const [sure, setSure] = useState(false);
  const { pending, error, run } = useAction();
  return (
    <>
      <button type="button" className="btn btn--primary" onClick={() => dialog.current?.showModal()}>
        Approve
      </button>
      <dialog ref={dialog} className="exam-dialog tch-dialog" aria-labelledby={id}>
        <h2 id={id}>Approve {className}&apos;s results?</h2>
        <div className="tch-dialog__body res-decide">
          <p>The marks, ratings and class teacher&apos;s comments are closed. Nobody outside the school sees anything until you publish, and you can open them again before that.</p>
          {(noComment > 0 || noResult.length > 0) && (
            <ul>
              {noComment > 0 && <li>{plural(noComment, "student has", "students have")} no comment from the class teacher.</li>}
              {noResult.length > 0 && <li>{listWords(noResult.slice(0, 5))}{noResult.length > 5 && ` and ${noResult.length - 5} more`} {noResult.length === 1 ? "has" : "have"} no marks in any subject and will get no report card.</li>}
            </ul>
          )}
          <div className="field">
            <label className="field__label" htmlFor={`${id}d`}>
              The next term starts on
            </label>
            <input id={`${id}d`} type="date" className="input" value={day} onChange={(e) => setDay(e.target.value)} aria-describedby={`${id}h`} />
            <p className="field__hint" id={`${id}h`}>
              Printed on every report card. Leave it empty if you don&apos;t know yet.
            </p>
          </div>
          {leaveOff.length > 0 && (
            <label className="checkbox">
              <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
              <span>
                {listWords(leaveOff.map((s) => s.name))} {leaveOff.length === 1 ? "has" : "have"} no marks. Leave {leaveOff.length === 1 ? "it" : "them"} off the report cards.
              </span>
            </label>
          )}
          {error && (
            <p className="field__error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="exam-dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={() => dialog.current?.close()} disabled={pending}>
            Cancel
          </button>
          <button type="button" className="btn btn--primary" disabled={pending || (leaveOff.length > 0 && !sure)} onClick={() => run(() => approveSheet(sheetId, { nextTermStarts: day, leaveOff: leaveOff.map((s) => s.key) }), () => dialog.current?.close())}>
            {pending ? "One moment…" : "Approve"}
          </button>
        </div>
      </dialog>
    </>
  );
}

const AFTER = "After this a mark can only be corrected, and the card shows the old and the new one.";

export function PublishButton({ sheetId, className, cards, noAttendance }: { sheetId: string; className: string; cards: number; /** The calendar has moved on, so days present can't be counted. */ noAttendance: string | null }) {
  return (
    <ConfirmButton
      action={publishSheet.bind(null, sheetId)}
      className="btn btn--primary"
      title={`Publish ${className}'s results?`}
      body={
        <>
          <p>{plural(cards, "report card is", "report cards are")} made. Students with an account, and their parents, can read them at once.</p>
          <p>{AFTER}</p>
          {noAttendance && <p>{noAttendance}</p>}
        </>
      }
      confirm={`Publish ${plural(cards, "report card")}`}
    >
      Publish
    </ConfirmButton>
  );
}

export function OpenAgainButton({ sheetId }: { sheetId: string }) {
  return (
    <ConfirmButton action={openSheetAgain.bind(null, sheetId)} className="btn btn--ghost" title="Open these results again?" body={<p>They stop being approved. Comments can be changed, and you can give a subject back to have its marks changed. Nothing is lost.</p>} confirm="Open again">
      Open again
    </ConfirmButton>
  );
}

export function PublishAllButton({ sheets }: { sheets: Array<{ id: string; name: string }> }) {
  return (
    <ConfirmButton
      action={publishSheets.bind(null, sheets.map((s) => s.id))}
      className="btn btn--primary"
      title={`Publish ${plural(sheets.length, "class", "classes")}?`}
      body={
        <>
          <p>{listWords(sheets.map((s) => s.name))}. Students with an account, and their parents, can read their report cards at once.</p>
          <p>{AFTER}</p>
        </>
      }
      confirm={`Publish ${plural(sheets.length, "class", "classes")}`}
    >
      Publish {plural(sheets.length, "approved class", "approved classes")}
    </ConfirmButton>
  );
}
