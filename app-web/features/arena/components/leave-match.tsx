"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { finishMatch } from "@/features/arena/server/actions";

/** Leaving part-way, with what it means said before it happens. */
export function LeaveMatch({ matchId, answered, total }: { matchId: string; answered: number; total: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const stands = answered * 2 >= total;

  if (!open) {
    return (
      <button type="button" className="btn btn--ghost btn--sm arena-leave" onClick={() => setOpen(true)}>
        Leave match
      </button>
    );
  }
  return (
    <div className="arena-leave-confirm" role="group" aria-labelledby="leave-title">
      <p id="leave-title">
        <b>Leave now?</b>{" "}
        {stands
          ? "You have answered at least half, so the match still counts. The questions left are blanks: no marks lost, just none gained."
          : "With fewer than half answered, the match is set aside and nothing is rated. Your answers so far still count as practice."}
      </p>
      <div className="arena-leave-confirm__actions">
        <button
          type="button"
          className="btn btn--secondary btn--sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const result = await finishMatch(matchId, true);
              router.replace("error" in result ? "/arena/blackout" : `/arena/match/${matchId}/result`);
            })
          }
        >
          {pending ? "Leaving…" : "Leave"}
        </button>
        <button type="button" className="btn btn--primary btn--sm" autoFocus onClick={() => setOpen(false)}>
          Keep playing
        </button>
      </div>
    </div>
  );
}
