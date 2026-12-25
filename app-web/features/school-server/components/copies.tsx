"use client";

import { copyNow } from "@/features/school-server/server/actions";
import { copyIsOld, sizeWords, whenWords } from "@/lib/domain/school-server/words";
import type { Drive, ServerFacts } from "@/lib/server/hub/facts";
import { CopyDrive } from "./copy-drive";
import { CopyPassword } from "./copy-password";
import { Said } from "./said";
import { useSaid } from "./use-said";

interface Props {
  copies: ServerFacts["copies"];
  admin: boolean;
  /** Shown to an administrator only. */
  folder: string | null;
  drives: Drive[];
  now: number;
}

export function Copies({ copies, admin, folder, drives, now }: Props) {
  const { pending, said, run } = useSaid();
  const { last, problem } = copies;
  const old = copyIsOld(last?.at ?? null, now);
  return (
    <section className="srv-copies" aria-labelledby="srv-copies-title">
      <h2 id="srv-copies-title">Safety copies</h2>
      <div className="srv-last" data-worry={old || problem ? true : undefined}>
        <p>
          {last ? (
            <>
              Last made <b>{whenWords(last.at, now)}</b>
            </>
          ) : (
            <b>None made yet</b>
          )}
        </p>
        <span>{last ? `${sizeWords(last.bytes)}. ${copies.count === 1 ? "It is the only one so far." : `${copies.count} are kept, ${sizeWords(copies.bytes)} in all.`}` : "The first is made tonight, or a few minutes after the computer is next switched on."}</span>
        <button type="button" className="btn btn--primary" disabled={pending} onClick={() => run(copyNow)}>
          {pending ? "Making a copy…" : "Make a copy now"}
        </button>
      </div>
      <Said said={said} />
      {problem && !said && <p className="banner banner--warning">The last try didn&apos;t work. {problem}</p>}
      <p className="srv-note">
        If this computer breaks or is stolen, a copy brings everything back: accounts, marks, results and registers. One is made every night at 2, or when the computer is next on, and kept for 14 days.
      </p>
      {admin ? (
        <>
          <CopyDrive copies={copies} drives={drives} now={now} />
          <CopyPassword locked={copies.locked} />
          <p className="srv-note">
            A copy holds children&apos;s names, marks and work. Keep a memory stick with copies on it locked away, as you would the school&apos;s registers.
          </p>
          <p className="srv-note">
            Copies on this computer are in <code>{folder}</code>. To put one back, use &quot;Put back a safety copy&quot; in the Start menu of this computer.
          </p>
        </>
      ) : null}
    </section>
  );
}
