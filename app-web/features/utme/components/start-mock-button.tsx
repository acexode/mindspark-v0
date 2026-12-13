"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { startMock } from "@/features/utme/server/mock-actions";
import type { MockKind } from "@/lib/domain/utme/types";

interface Props {
  kind: MockKind;
  subjectId?: string;
  label: string;
  variant?: "primary" | "secondary";
  size?: "md" | "lg";
}

/** Starts (or resumes) a mock on the server, then opens the exam screen. */
export function StartMockButton({ kind, subjectId, label, variant = "primary", size = "md" }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <button
        type="button"
        className={`btn btn--${variant}${size === "lg" ? " btn--lg" : ""}`}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await startMock(kind, subjectId);
            if (result.ok) router.push(`/utme/mock/${result.id}`);
            else setError(result.message);
          })
        }
      >
        {pending ? "Preparing your paper…" : label}
      </button>
      {error && (
        <p role="alert" className="field__error" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
    </>
  );
}
