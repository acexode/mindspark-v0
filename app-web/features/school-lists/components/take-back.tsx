"use client";

import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import { takeBackAgreement } from "../server/student-actions";

export function TakeBack({ schoolId, school }: { schoolId: string; school: string }) {
  return (
    <ConfirmButton
      action={() => takeBackAgreement(schoolId)}
      className="btn btn--ghost btn--sm"
      title="Stop sharing with your school?"
      body={
        <>
          <p>Staff at {school} go back to seeing only your name on the class list. You also can&apos;t take the tests your teachers set until you agree again.</p>
          <p>Your own learning stays exactly as it is.</p>
        </>
      }
      confirm="Stop sharing"
    >
      Stop sharing
    </ConfirmButton>
  );
}
