"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { startPatternCheck } from "@/features/mistakes/server/pattern-actions";

/** The check's first screen: what it is, how long, and a start button that fixes its questions on the server. */
export function StartCheck({ id, name, wording }: { id: string; name: string; wording: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <section className="pt-start" aria-labelledby="pt-start-title">
      <span className="eyebrow">Quick check · about 2 minutes</span>
      <h1 id="pt-start-title">Three quick questions will tell us</h1>
      <figure className="pt-start__pattern">
        <figcaption>
          <MathText text={name} />
        </figcaption>
        <blockquote>
          <MathText text={wording} />
        </blockquote>
      </figure>
      <ul className="pt-start__notes">
        <li>Answer the way you normally would. There is no clock.</li>
        <li>They count as ordinary practice, so your mastery moves as usual.</li>
        <li>If two or more go wrong in this same way, we will show you a short fix. If not, it was a false alarm.</li>
      </ul>
      <button
        type="button"
        className="btn btn--primary btn--lg"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await startPatternCheck(id);
            if (result.ok) router.refresh();
            else setMessage(result.message ?? "Something went wrong. Try again.");
          })
        }
      >
        {pending ? "Getting the questions…" : "Start the check"} <ArrowRight size={18} weight="bold" aria-hidden />
      </button>
      {message && (
        <p className="pt-start__error" role="alert">
          {message}
        </p>
      )}
    </section>
  );
}
