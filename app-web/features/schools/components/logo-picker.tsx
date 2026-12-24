"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { Buildings } from "@phosphor-icons/react";
import { useAction } from "@/features/classes/components/teacher/use-action";
import { saveLogo } from "@/features/schools/server/school-actions";
import { shrinkLogo } from "@/lib/utils/shrink-logo";

export function LogoPicker({ schoolId, logo }: { schoolId: string; logo: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [unreadable, setUnreadable] = useState<string | null>(null);
  const { pending, error, run } = useAction();

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setUnreadable(null);
    if (!file) return;
    try {
      const small = await shrinkLogo(file);
      run(() => saveLogo(schoolId, small));
    } catch {
      setUnreadable("That file isn't a picture we can read. Choose a PNG or JPG.");
    }
  }

  return (
    <div className="sch-logo">
      <div className="sch-logo__frame">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- a small data URL
          <img src={logo} alt="The school's logo" />
        ) : (
          <Buildings size={32} aria-hidden />
        )}
      </div>
      <div className="sch-logo__do">
        <p>Printed at the top of class lists, results and reports.</p>
        <div className="tch-form__actions">
          <button type="button" className="btn btn--secondary" disabled={pending} onClick={() => input.current?.click()}>
            {pending ? "Saving…" : logo ? "Change the logo" : "Add a logo"}
          </button>
          {logo && (
            <button type="button" className="btn btn--ghost" disabled={pending} onClick={() => run(() => saveLogo(schoolId, null))}>
              Remove
            </button>
          )}
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pick} />
        </div>
        {(unreadable ?? error) && <p className="field__error" role="alert">{unreadable ?? error}</p>}
      </div>
    </div>
  );
}
