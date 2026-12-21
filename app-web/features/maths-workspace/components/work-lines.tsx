"use client";

import { CheckCircle, CircleDashed, PencilSimple, Trash, Warning, WarningCircle, XCircle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { LineCheck, LineStatus } from "@/lib/domain/maths-workspace/check";

/**
 * The working, one line per row: the question as line 0, then each line the student wrote with the checker's verdict
 * as an icon and a word (never colour alone) and, on the line that went wrong, the reason in a sentence.
 */
interface WorkLinesProps {
  start: string;
  lines: string[];
  checks: Array<LineCheck | null>;
  editing: number | null;
  locked: boolean;
  onEdit(index: number): void;
  onRemove(index: number): void;
}

const LABEL: Record<LineStatus | "checking", string> = {
  ok: "Follows",
  caution: "Follows, with care",
  unchecked: "Not checked",
  wrong: "Doesn't follow",
  unreadable: "Can't read",
  waiting: "Waiting",
  checking: "Checking",
};

function StatusIcon({ status }: { status: LineStatus | "checking" }) {
  if (status === "ok") return <CheckCircle size={20} weight="fill" aria-hidden />;
  if (status === "caution") return <Warning size={20} weight="fill" aria-hidden />;
  if (status === "wrong") return <XCircle size={20} weight="fill" aria-hidden />;
  if (status === "unreadable") return <WarningCircle size={20} weight="fill" aria-hidden />;
  return <CircleDashed size={20} aria-hidden />;
}

export function WorkLines({ start, lines, checks, editing, locked, onEdit, onRemove }: WorkLinesProps) {
  return (
    <ol className="mw-lines" aria-label="Your working">
      <li className="mw-line is-question">
        <span className="mw-line__num" aria-hidden>
          0
        </span>
        <div className="mw-line__body">
          <span className="mw-line__tag">Question</span>
          <div className="mw-line__math">
            <MathText text={`$${start}$`} />
          </div>
        </div>
      </li>
      {lines.map((line, i) => {
        const check = checks[i];
        const status: LineStatus | "checking" = check?.status ?? "checking";
        const final = check?.final && status === "ok";
        const note = check?.message && status !== "ok" ? check.message : null;
        return (
          <li key={i} className={`mw-line is-${status}${editing === i ? " is-editing" : ""}${final ? " is-final" : ""}`}>
            <span className="mw-line__num" aria-hidden>
              {i + 1}
            </span>
            <div className="mw-line__body">
              <span className="sr-only">Line {i + 1}: </span>
              <div className="mw-line__math">
                <MathText text={`$${line}$`} />
              </div>
              {note && (
                <p className="mw-line__note" role={status === "wrong" || status === "unreadable" ? "alert" : undefined}>
                  <MathText text={note} />
                </p>
              )}
            </div>
            <span className="mw-line__status">
              <StatusIcon status={status} />
              <span>{final ? "Answer" : LABEL[status]}</span>
            </span>
            {!locked && (
              <span className="mw-line__tools">
                <button type="button" className="btn btn--ghost btn--icon btn--sm" onClick={() => onEdit(i)} aria-label={`Edit line ${i + 1}`}>
                  <PencilSimple size={16} aria-hidden />
                </button>
                <button type="button" className="btn btn--ghost btn--icon btn--sm" onClick={() => onRemove(i)} aria-label={`Remove line ${i + 1}`}>
                  <Trash size={16} aria-hidden />
                </button>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
