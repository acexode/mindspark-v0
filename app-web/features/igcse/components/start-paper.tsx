"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { startIgcsePaper } from "@/features/igcse/server/paper-actions";

interface Props {
  subjectId: string;
  paperId: string;
  kind: "timed" | "print";
  label: string;
  variant?: "primary" | "secondary" | "ghost";
}

/** Builds a paper on the server and opens it: on screen with its clock running, or ready to print. */
export function StartPaper({ subjectId, paperId, kind, label, variant = "secondary" }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const open = () =>
    start(async () => {
      setError(null);
      const result = await startIgcsePaper(subjectId, paperId, kind).catch(() => ({ ok: false as const, message: "That didn't go through. Check your connection and try again." }));
      if (result.ok) router.push(`/igcse/paper/${result.id}${kind === "print" ? "/print" : ""}` as Route);
      else setError(result.message);
    });
  return (
    <>
      <button type="button" className={`btn btn--${variant}`} disabled={pending} onClick={open}>
        {pending ? "Making your paper…" : label}
      </button>
      {error && (
        <p role="alert" className="field__error">
          {error}
        </p>
      )}
    </>
  );
}
