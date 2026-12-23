"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { liveProgress } from "@/features/classes/server/teacher-actions";
import { clockWords } from "@/lib/domain/classes/schedule";
import type { LiveRow } from "@/lib/server/classes/results";

const POLL_MS = 8000;
const GROUPS = [
  { state: "working", title: "Working on it" },
  { state: "handed-in", title: "Handed in" },
  { state: "not-started", title: "Not started" },
] as const;

function RowNote({ row }: { row: LiveRow }) {
  const parts = [row.ranOut && "time ran out", row.extra && `+${row.extra} min`, row.state === "not-started" && row.until && `until ${clockWords(row.until)}`].filter(Boolean);
  return parts.length > 0 ? <small>{parts.join(", ")}</small> : null;
}

/** Who has started and who is done, kept up to date while the test runs. */
export function LiveView({ testId, times, initial }: { testId: string; times: number; initial: LiveRow[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  // The page draws itself again when time is added; its rows are then newer than the last poll's.
  useEffect(() => setRows(initial), [initial]);
  useEffect(() => {
    let busy = false;
    const timer = window.setInterval(async () => {
      if (busy || document.hidden) return;
      busy = true;
      const live = await liveProgress(testId).catch(() => null);
      busy = false;
      if (!live) return;
      setRows(live.rows);
      // The words above change when time is added elsewhere, and when the last student finishes.
      const nobodyLeft = initial.some((r) => r.state === "working") && !live.rows.some((r) => r.state === "working");
      if (live.state === "closed" || live.times !== times || nobodyLeft) router.refresh();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [testId, times, initial, router]);

  const done = rows.filter((r) => r.state === "handed-in").length;
  return (
    <section className="tch-live" aria-labelledby="live-title">
      <h2 id="live-title" aria-live="polite">
        <b className="num">{done}</b> of <span className="num">{rows.length}</span> handed in
      </h2>
      <div className="tch-live__bar" role="img" aria-label={`${done} of ${rows.length} handed in`}>
        {(["handed-in", "working", "not-started"] as const).map((state) => (
          <span key={state} data-state={state} style={{ flexGrow: rows.filter((r) => r.state === state).length }} />
        ))}
      </div>
      <div className="tch-live__groups">
        {GROUPS.map((g) => {
          const names = rows.filter((r) => r.state === g.state);
          return (
            <div key={g.state} data-state={g.state}>
              <h3>
                {g.title} <span className="num">{names.length}</span>
              </h3>
              {names.length === 0 ? (
                <p>Nobody</p>
              ) : (
                <ul>
                  {names.map((r) => (
                    <li key={r.memberId}>
                      {r.name}
                      <RowNote row={r} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
