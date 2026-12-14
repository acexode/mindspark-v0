"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowCounterClockwise, Check } from "@phosphor-icons/react";
import { markPlanSlot } from "@/features/planner/server/actions";
import type { MarkStatus } from "@/lib/domain/planner/types";

/** Done / Skip for one session. The server re-derives the slot from the plan; this only names it. */
export function SlotActions({ date, slotKey, status, title }: { date: string; slotKey: string; status: MarkStatus | null; title: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [current, setCurrent] = useState(status);
  const [error, setError] = useState<string | null>(null);

  const set = (next: MarkStatus | null) =>
    start(async () => {
      setError(null);
      const previous = current;
      setCurrent(next);
      const result = await markPlanSlot({ date, key: slotKey, status: next });
      if (!result.ok) {
        setCurrent(previous);
        setError(result.message);
      }
      router.refresh();
    });

  if (current) {
    return (
      <div className="slot-actions" data-pending={pending || undefined}>
        <span className={`slot-actions__state is-${current}`}>
          {current === "done" ? <Check size={14} weight="bold" aria-hidden /> : null}
          {current === "done" ? "Done" : "Skipped"}
        </span>
        <button type="button" className="slot-actions__undo" onClick={() => set(null)} disabled={pending} aria-label={`Undo: ${title}`}>
          <ArrowCounterClockwise size={14} aria-hidden /> Undo
        </button>
        {error && <span role="alert" className="slot-actions__error">{error}</span>}
      </div>
    );
  }

  return (
    <div className="slot-actions" data-pending={pending || undefined}>
      <button type="button" className="slot-actions__btn is-done" onClick={() => set("done")} disabled={pending} aria-label={`Mark done: ${title}`}>
        <Check size={14} weight="bold" aria-hidden /> Done
      </button>
      <button type="button" className="slot-actions__btn" onClick={() => set("skipped")} disabled={pending} aria-label={`Skip: ${title}`}>
        Skip
      </button>
      {error && <span role="alert" className="slot-actions__error">{error}</span>}
    </div>
  );
}
