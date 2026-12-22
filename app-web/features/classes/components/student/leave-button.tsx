"use client";

import { leaveClass } from "@/features/classes/server/student-actions";
import { ConfirmButton } from "../teacher/confirm-button";

export function LeaveButton({ classId, className, teacher }: { classId: string; className: string; teacher: string }) {
  return (
    <ConfirmButton
      action={() => leaveClass(classId)}
      className="btn btn--secondary"
      title={`Leave ${className}?`}
      body={
        <>
          <p>Your name and results leave {teacher}&apos;s lists straight away, and you can no longer take this class&apos;s tests or see their results here.</p>
          <p>If you join again with the code, they come back.</p>
        </>
      }
      confirm="Leave the class"
      danger
    >
      Leave this class
    </ConfirmButton>
  );
}
