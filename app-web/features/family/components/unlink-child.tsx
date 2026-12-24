"use client";

import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import { unlinkChild } from "@/features/family/server/parent-actions";

export function UnlinkChild({ childId, name, made, care }: { childId: string; name: string; made: boolean; care: boolean }) {
  return (
    <ConfirmButton
      action={() => unlinkChild(childId)}
      className="btn btn--secondary"
      title={`Unlink yourself from ${name}?`}
      body={
        <>
          <p>You won&apos;t see {name}&apos;s progress or report any more, and {name} will be told.</p>
          {made && <p>You made this account, but it is {name}&apos;s: it carries on, with the same username and password.</p>}
          {care && <p>You also lose the ways to make them a new password, download their record or delete the account. To delete it, do that first.</p>}
          <p>To link again you&apos;ll need a new code from {name}.</p>
        </>
      }
      confirm="Unlink me"
      danger
    >
      Unlink from {name}
    </ConfirmButton>
  );
}
