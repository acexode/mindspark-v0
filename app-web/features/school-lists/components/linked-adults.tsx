"use client";

import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import { removeParent } from "../server/list-actions";

interface Props {
  schoolId: string;
  student: { id: string; name: string };
  adults: Array<{ id: string; name: string; since: string }>;
}

/** Adults linked with a code from this school, and the way to undo one that went to the wrong person. */
export function LinkedAdults({ schoolId, student, adults }: Props) {
  return (
    <div className="sl-help">
      {adults.map((a) => (
        <div key={a.id} className="sl-help__row">
          <div>
            <h3>{a.name}</h3>
            <p>Linked on {a.since} with a code from your school.</p>
          </div>
          <ConfirmButton
            action={() => removeParent(schoolId, student.id, a.id)}
            label={`Remove ${a.name}`}
            title={`Remove ${a.name}?`}
            body={
              <>
                <p>
                  They stop seeing how {student.name} is doing, at once. They keep their own account, and a new code can link them again.
                </p>
                <p>{student.name} will be told, and it goes in the school&apos;s record.</p>
              </>
            }
            confirm="Remove"
            danger
          >
            Remove
          </ConfirmButton>
        </div>
      ))}
    </div>
  );
}
