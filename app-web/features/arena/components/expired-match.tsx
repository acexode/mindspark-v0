"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { finishMatch } from "@/features/arena/server/actions";

/** A match left open past its time: it is closed on the server (under the usual leaving rule), then shown. */
export function ExpiredMatch({ matchId }: { matchId: string }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void finishMatch(matchId, true).then((result) => {
      if ("error" in result) setFailed(true);
      else router.replace(`/arena/match/${matchId}/result`);
    });
  }, [matchId, router]);
  return (
    <div className="card arena-note" role="status">
      {failed ? "This match could not be closed. Go back to the Arena and start another." : "This match ran out of time. Closing it…"}
    </div>
  );
}
