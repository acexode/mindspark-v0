"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { QrCode } from "@/components/ui/qr-code";
import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import { invitePath, type InviteKind } from "@/lib/domain/invites/invite";
import { showInviteCode } from "@/lib/domain/schools/codes";
import type { ListedStudent } from "@/lib/server/school-lists/list";
import { giveNewPassword, makeLinkCode, makeParentCode } from "../server/list-actions";
import { OnePassword } from "./one-password";

interface Props {
  schoolId: string;
  school: string;
  site: string | null;
  student: ListedStudent;
  slipsHref: string;
}

const LOST = { ok: false as const, message: "That didn't reach us. Check your connection and try again." };

/** What can be done about one student's log-in, and only what applies to them. */
export function StudentHelp({ schoolId, school, site, student, slipsHref }: Props) {
  const [made, setMade] = useState<{ username: string; password: string } | null>(null);
  const { name, state } = student;

  if (made) return <OnePassword name={name} className={student.className} school={school} site={site} {...made} />;
  return (
    <div className="sl-help">
      {(state === "in" || state === "reset") && (
        <Row title="Forgotten password" words={state === "reset" ? `${name} was given a new password and hasn't used it yet. You can make another.` : `Make a new one-time password for ${name}. The school can do this because it made the account.`}>
          <ConfirmButton
            action={async () => {
              const result = await giveNewPassword(schoolId, student.id).catch(() => LOST);
              if (result.ok) setMade({ username: result.username, password: result.password });
              return result;
            }}
            className="btn btn--primary"
            title={`Make a new password for ${name}?`}
            body={
              <>
                <p>Their old password stops working and they&apos;re signed out everywhere. You&apos;ll see the new one once.</p>
                <p>{name} will be told that you did this and when, and it goes in the school&apos;s record.</p>
              </>
            }
            confirm="Make a new password"
          >
            New password
          </ConfirmButton>
        </Row>
      )}
      {(state === "none" || state === "waiting") && (
        <>
          <Row title={state === "none" ? "No log-in yet" : "Hasn't logged in yet"} words={state === "none" ? `Make a log-in for ${name} and print the slip.` : `If the slip is lost, print a new one. The old one stops working.`}>
            <Link className="btn btn--primary" href={slipsHref}>
              {state === "none" ? "Make a log-in" : "Print a new slip"}
            </Link>
          </Row>
          <CodeRow title="Already uses Mindspark" words={`${name} can keep their own account. Give them this code to enter under Classes.`} kind="school" site={site} button="Make a code" make={() => makeLinkCode(schoolId, student.id)} />
        </>
      )}
      {state === "own" && <Row title="Their own account" words={`${name} made this account, so the school can't change its password. If they forget it, a parent who is linked to them can help.`} />}
      {state !== "none" && (state !== "own" || student.agreed) && (
        <CodeRow title="A parent's code" words="Links a parent or guardian. Give it only to someone you know is theirs: whoever uses it sees how they are doing." kind="family" site={site} button="Make a parent's code" make={() => makeParentCode(schoolId, student.id)} />
      )}
    </div>
  );
}

function Row({ title, words, children }: { title: string; words: string; children?: React.ReactNode }) {
  return (
    <div className="sl-help__row">
      <div>
        <h3>{title}</h3>
        <p>{words}</p>
      </div>
      {children}
    </div>
  );
}

interface CodeRowProps {
  title: string;
  words: string;
  kind: InviteKind;
  site: string | null;
  button: string;
  make: () => Promise<{ ok: true; code: string; expiresAt: string } | { ok: false; message: string }>;
}

function CodeRow({ title, words, kind, site, button, make }: CodeRowProps) {
  const [pending, start] = useTransition();
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = () =>
    start(async () => {
      const result = await make().catch(() => LOST);
      setCode(result.ok ? result.code : null);
      setError(result.ok ? null : result.message);
    });
  return (
    <div className="sl-help__row">
      <div>
        <h3>{title}</h3>
        <p>{words}</p>
        {error && (
          <p className="field__error" role="alert">
            {error}
          </p>
        )}
      </div>
      {code ? (
        <div className="sl-code" role="status">
          {site && <QrCode text={`${site}${invitePath({ kind, code })}`} label={title} />}
          <b>{showInviteCode(code)}</b>
          <span>Shown once. Works for one person{kind === "family" ? ", for two days" : ""}.</span>
        </div>
      ) : (
        <button type="button" className="btn btn--secondary" disabled={pending} onClick={run}>
          {pending ? "One moment…" : button}
        </button>
      )}
    </div>
  );
}
