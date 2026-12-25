"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowSquareOut, CheckCircle, ShieldCheck } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { EducationLevel } from "@/lib/domain/student/types";
import { agreeToNotice, type AgreeState } from "@/features/privacy/server/actions";
import { logOut } from "@/features/auth/server/actions";
import { LeaveForm } from "@/features/offline/components/leave-form";
import { ConsentChecks } from "./consent-checks";

interface Props {
  level: EducationLevel | "teacher" | "adult";
  next: string;
  name: string;
  summary: string[];
  /** True when they agreed to an older version: the wording says it changed. */
  changed: boolean;
  /** A linked parent has agreed to this version in their own name. */
  parentAgreed?: boolean;
  /** Whose saved topics this device may hold (lib/server/offline/owner.ts): they go when the student logs out. */
  deviceOwner?: string | null;
}

const INITIAL: AgreeState = {};

/** The one-time step for an existing account: read the notice (in a new tab), tick, carry on. */
export function AgreeForm({ level, next, name, summary, changed, parentAgreed, deviceOwner = null }: Props) {
  const [state, action, pending] = useActionState(agreeToNotice, INITIAL);
  const errors = state.errors ?? {};
  // "Mrs" on its own is no way to greet a teacher.
  const first = level === "teacher" || level === "adult" ? name.trim() : name.trim().split(/\s+/)[0];

  return (
    <div className="pv-card pv-agree">
      <span className="pv-card__icon" aria-hidden>
        <ShieldCheck size={28} weight="duotone" />
      </span>
      <h1 className="heading-2">{changed ? "Our privacy notice has changed" : `Before you carry on${first ? `, ${first}` : ""}`}</h1>
      <p className="text-secondary">
        {changed
          ? "Please read the new version. It says what Mindspark keeps about you and who sees it."
          : "We've written down, in plain words, what Mindspark keeps about you, why, and who sees it. It takes about three minutes to read."}
      </p>

      <ul className="pv-agree__points">
        {summary.map((line) => (
          <li key={line}>
            <CheckCircle size={18} weight="fill" aria-hidden />
            <MathText text={line} />
          </li>
        ))}
      </ul>

      <Link href="/privacy" target="_blank" rel="noopener" className="pv-agree__read">
        Read the privacy notice <ArrowSquareOut size={16} aria-hidden />
        <span className="visually-hidden"> (opens in a new tab)</span>
      </Link>

      <form action={action} className="pv-agree__form" noValidate>
        <input type="hidden" name="next" value={next} />
        <ConsentChecks level={level} errors={errors} parentAgreed={parentAgreed} />
        <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
          {pending ? "Saving…" : "Continue"}
        </button>
      </form>
      <LeaveForm action={logOut} owner={deviceOwner} className="pv-agree__out">
        <button type="submit" className="btn btn--ghost btn--sm">
          Not now, log out
        </button>
      </LeaveForm>
    </div>
  );
}
