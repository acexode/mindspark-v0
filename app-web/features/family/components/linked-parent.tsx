"use client";

import { useState } from "react";
import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import { useAction } from "@/features/classes/components/teacher/use-action";
import { removeParentLink, setParentShares } from "@/features/family/server/student-actions";
import { SHARE_CHOICES } from "@/lib/domain/family/sees";
import type { Shares } from "@/lib/domain/schools/types";

/** `shares` is there only for a university student, who decides what is seen and may remove anyone. */
export function LinkedParentRow({ parent: { id, name, note, shares } }: { parent: { id: string; name: string; note: string; shares: Shares | null } }) {
  return (
    <li>
      <div className="fam-people__who">
        <div>
          <b>{name}</b>
          <p>{note}</p>
        </div>
        {shares && (
          <ConfirmButton action={() => removeParentLink(id)} className="btn btn--ghost btn--sm" label={`Remove ${name}`} title={`Remove ${name}?`} body={<p>They stop seeing anything you&apos;ve shared, straight away. To link again they&apos;ll need a new code from you.</p>} confirm="Remove" danger>
            Remove
          </ConfirmButton>
        )}
      </div>
      {shares && <Sharing id={id} name={name} saved={shares} />}
    </li>
  );
}

function Sharing({ id, name, saved }: { id: string; name: string; saved: Shares }) {
  const [shares, setShares] = useState(saved);
  const { pending, error, run } = useAction();
  const flip = (key: keyof Shares) => {
    const next = { ...shares, [key]: !shares[key] };
    setShares(next);
    run(async () => {
      const result = await setParentShares(id, next);
      if (!result.ok) setShares(shares);
      return result;
    });
  };
  return (
    <fieldset className="fam-share">
      <legend>What {name} sees</legend>
      {SHARE_CHOICES.map(({ key, label, hint }) => (
        <label key={key}>
          <input type="checkbox" checked={shares[key]} onChange={() => flip(key)} disabled={pending} />
          <span>
            <b>{label}</b>
            <small>{hint}</small>
          </span>
        </label>
      ))}
      <p role="status">{error ?? (Object.values(shares).some(Boolean) ? "Saved. Change it whenever you like." : "Nothing is shared.")}</p>
    </fieldset>
  );
}
