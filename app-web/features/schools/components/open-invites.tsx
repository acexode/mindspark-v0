"use client";

import { useState } from "react";
import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import { cancelInvite, replaceInvite, type MadeInvite } from "@/features/schools/server/staff-actions";
import { InviteCard } from "./invite-card";

export interface OpenInvite {
  id: string;
  name: string;
  /** "a teacher", "an administrator and teaching ..." */
  as: string;
  /** "Runs out on Thursday 31 December", or that it has. */
  until: string;
  over: boolean;
}

/** Invitations nobody has used. The link itself is never shown again, so a lost one is replaced. */
export function OpenInvites({ schoolId, school, invites, canSend }: { schoolId: string; school: string; invites: OpenInvite[]; canSend: boolean }) {
  const [made, setMade] = useState<MadeInvite | null>(null);
  return (
    <>
      {made && (
        <InviteCard invite={made} school={school}>
          <button type="button" className="btn btn--ghost" onClick={() => setMade(null)}>
            Done
          </button>
        </InviteCard>
      )}
      <ul className="sch-list">
        {invites.map((i) => (
          <li key={i.id}>
            <div>
              <b>{i.name}</b>
              <span>Invited as {i.as}</span>
            </div>
            <span data-late={i.over || undefined}>{i.until}</span>
            <div className="sch-list__do">
              {canSend && (
                <ConfirmButton
                  action={async () => {
                    const result = await replaceInvite(schoolId, i.id);
                    if (result.ok) setMade(result.invite);
                    return result;
                  }}
                  className="btn btn--secondary btn--sm"
                  label={`New link for ${i.name}`}
                  title={`Make a new link for ${i.name}?`}
                  body={<p>The one you sent before stops working. You&apos;ll see the new one once, and it works for seven days.</p>}
                  confirm="Make a new link"
                >
                  New link
                </ConfirmButton>
              )}
              <ConfirmButton action={() => cancelInvite(schoolId, i.id)} className="btn btn--ghost btn--sm" label={`Cancel the invitation for ${i.name}`} title={`Cancel the invitation for ${i.name}?`} body={<p>The link stops working at once. You can invite them again later.</p>} confirm="Cancel the invitation" danger>
                Cancel
              </ConfirmButton>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
