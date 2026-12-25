"use client";

import { useRef, useState } from "react";
import { setCopyPassword } from "@/features/school-server/server/actions";
import { Said } from "./said";
import { useSaid } from "./use-said";

export function CopyPassword({ locked }: { locked: boolean }) {
  const { pending, said, run } = useSaid();
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const remove = () => {
    const data = new FormData();
    data.set("remove", "1");
    run(() => setCopyPassword(data));
  };
  return (
    <div className="srv-set">
      <h3>Password</h3>
      <p>{locked ? "Copies can be opened only with the password you chose. Older ones keep the password they had, or none." : "Without one, anybody who finds a memory stick with a copy on it can read it."}</p>
      {open ? (
        <form
          ref={form}
          className="srv-set__form"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            run(() => setCopyPassword(data), () => setOpen(false));
          }}
        >
          <div className="field">
            <label className="field__label" htmlFor="srv-password">Password for copies</label>
            <input id="srv-password" name="password" type="password" className="input" autoComplete="new-password" required />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="srv-again">The same again</label>
            <input id="srv-again" name="again" type="password" className="input" autoComplete="new-password" required />
          </div>
          <p className="srv-warn">Write it down and keep it in the school&apos;s safe. If it is lost, nobody can open these copies, and we can&apos;t either.</p>
          <div className="srv-set__row">
            <button type="submit" className="btn btn--primary" disabled={pending}>
              {pending ? "Saving…" : "Save the password"}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="srv-set__row">
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => setOpen(true)}>
            {locked ? "Change the password" : "Set a password"}
          </button>
          {locked && (
            <button type="button" className="btn btn--ghost btn--sm" disabled={pending} onClick={remove}>
              Take it off
            </button>
          )}
        </div>
      )}
      <Said said={said} />
    </div>
  );
}
