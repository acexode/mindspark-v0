"use client";

import { useState } from "react";
import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import { resetChildPassword } from "@/features/family/server/parent-actions";
import { OnceOnly } from "./once-only";

export function NewPassword({ childId, name, username }: { childId: string; name: string; username: string }) {
  const [password, setPassword] = useState<string | null>(null);
  const make = async () => {
    const result = await resetChildPassword(childId);
    if (result.ok) setPassword(result.password);
    return result;
  };
  return (
    <>
      {password && (
        <div role="status" className="fam-form">
          <OnceOnly username={username} password={password} />
          <p className="fam-note">Write it down now: it won&apos;t be shown again. {name} logs in with it once, then chooses their own.</p>
        </div>
      )}
      <ConfirmButton
        action={make}
        className="btn btn--secondary"
        title={`Make a new password for ${name}?`}
        body={
          <p>
            Their old password stops working and they&apos;re logged out everywhere. {name} will be told that you did this. You&apos;ll see the new password once.
          </p>
        }
        confirm="Make a password"
      >
        {password ? "Make another" : "Make a one-time password"}
      </ConfirmButton>
    </>
  );
}
