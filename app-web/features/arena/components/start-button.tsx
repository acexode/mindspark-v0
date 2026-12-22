"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { startArenaMatch } from "@/features/arena/server/actions";
import type { StartRequest } from "@/lib/domain/arena/types";

interface Props {
  request: StartRequest;
  label: ReactNode;
  /** Read by screen readers when the visible label is short ("Duel"). */
  ariaLabel?: string;
  variant?: "primary" | "secondary" | "ghost" | "on-ink";
  size?: "sm" | "md" | "lg";
}

/** Makes (or resumes) a match on the server, then opens the match screen. */
export function StartButton({ request, label, ariaLabel, variant = "primary", size = "md" }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const cls = ["btn", variant === "on-ink" ? "btn--primary arena-btn-on-ink" : `btn--${variant}`, size === "sm" ? "btn--sm" : size === "lg" ? "btn--lg" : ""].filter(Boolean).join(" ");

  return (
    <span className="arena-start">
      <button
        type="button"
        className={cls}
        aria-label={ariaLabel}
        aria-busy={pending || undefined}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await startArenaMatch(request);
            if (result.ok) router.push(`/arena/match/${result.id}`);
            else setError(result.message);
          })
        }
      >
        {pending ? "Setting up…" : label}
      </button>
      {error && (
        <span role="alert" className="arena-start__error">
          {error}
        </span>
      )}
    </span>
  );
}
