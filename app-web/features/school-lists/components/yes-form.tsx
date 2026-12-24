"use client";

import Link from "next/link";
import { useActionState } from "react";
import { MAX_NAME } from "@/lib/domain/school-lists/names";
import { agreeToSchool, joinMySchool, type JoinState } from "../server/student-actions";

type Props = { school: string } & ({ kind: "join"; code: string } | { kind: "agree"; schoolId: string; /** Theirs already, or empty while it is only what the school's list says. */ name: string });

/** A clear yes, or not now. Saying no costs nothing and is one press. */
export function YesForm(props: Props) {
  const [state, action, pending] = useActionState(props.kind === "join" ? joinMySchool : agreeToSchool, {} as JoinState);
  return (
    <form action={action} className="ms-yes">
      {props.kind === "join" ? (
        <input type="hidden" name="code" value={props.code} />
      ) : (
        <>
          <input type="hidden" name="school" value={props.schoolId} />
          <div className="field">
            <label className="field__label" htmlFor="called">
              What should Mindspark call you?
            </label>
            <input id="called" name="name" className="input" defaultValue={props.name} placeholder="Your first name" maxLength={MAX_NAME} autoComplete="given-name" />
          </div>
        </>
      )}
      <label className="checkbox">
        <input type="checkbox" name="agree" aria-describedby={state.error ? "yes-error" : undefined} />
        <span>I&apos;ve read this, and I agree that staff at {props.school} can see it.</span>
      </label>
      {state.error && (
        <p className="field__error" id="yes-error" role="alert">
          {state.error}
        </p>
      )}
      <div className="sl-actions">
        <button type="submit" className="btn btn--primary btn--lg" disabled={pending}>
          {pending ? "One moment…" : props.kind === "join" ? "Agree and join" : "I agree"}
        </button>
        <Link className="btn btn--ghost btn--lg" href="/home">
          Not now
        </Link>
      </div>
    </form>
  );
}
