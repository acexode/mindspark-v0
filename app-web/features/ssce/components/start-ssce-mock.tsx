"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { startSsceMock } from "@/features/ssce/server/mock-actions";

/** Starts (or resumes) a timed objective paper on the server, then opens the exam screen. */
export function StartSsceMock({ subjectId, label, variant = "primary" }: { subjectId: string; label: string; variant?: "primary" | "secondary" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="ssce-start">
      <button
        type="button"
        className={`btn btn--${variant}`}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await startSsceMock(subjectId);
            if (result.ok) router.push(`/ssce/mock/${result.id}`);
            else setError(result.message);
          })
        }
      >
        {pending ? "Preparing your paper…" : label}
      </button>
      {error && (
        <p role="alert" className="field__error">
          {error}
        </p>
      )}
    </div>
  );
}
