"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { submitSavedIgcsePaper } from "@/features/igcse/server/paper-actions";

/** Time ran out with the page closed: the answers saved last are marked when the student comes back. */
export function MarkOnOpen({ id }: { id: string }) {
  const router = useRouter();
  const started = useRef(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    submitSavedIgcsePaper(id).then(
      (r) => (r.ok ? router.refresh() : setFailed(true)),
      () => setFailed(true),
    );
  }, [id, router]);
  return (
    <section className="page ig-gate">
      <h1>{failed ? "We couldn't mark your paper" : "Marking your paper…"}</h1>
      <p>{failed ? "Your answers are safe. Reload this page to try again." : "Time ran out, so we are marking the answers you had saved."}</p>
    </section>
  );
}
