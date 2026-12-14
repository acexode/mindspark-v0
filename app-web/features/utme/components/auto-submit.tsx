"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { submitMock } from "@/features/utme/server/mock-actions";

/** Time ran out with the tab closed: mark the last saved answers, then show the result. */
export function AutoSubmit({ id, submit = submitMock }: { id: string; submit?: (id: string, answers: Record<string, string>, flagged: string[]) => Promise<unknown> }) {
  const router = useRouter();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void submit(id, {}, []).then(() => router.refresh());
  }, [id, router, submit]);
  return (
    <section className="page utme">
      <div className="card utme-card" style={{ alignItems: "center", textAlign: "center", padding: 48 }}>
        <h1 className="heading-2">Marking your paper…</h1>
        <p className="text-muted">Time ran out, so we are marking the answers you had saved.</p>
      </div>
    </section>
  );
}
