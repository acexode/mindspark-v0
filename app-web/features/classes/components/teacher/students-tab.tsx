"use client";

import { UserMinus } from "@phosphor-icons/react";
import { removeMember } from "@/features/classes/server/teacher-actions";
import { plural } from "@/lib/domain/classes/labels";
import { ConfirmButton } from "./confirm-button";

interface Props {
  classId: string;
  /** Alphabetical. */
  members: Array<{ id: string; name: string; joined: string }>;
}

export function StudentsTab({ classId, members }: Props) {
  return (
    <section className="tch-section" aria-labelledby="students-title">
      <div className="tch-section__head">
        <h2 id="students-title">{plural(members.length, "student")}</h2>
        <p>The name each student joined with. You see their results in this class&apos;s tests and nothing else they do in Mindspark.</p>
      </div>
      <ol className="tch-register">
        {members.map((m) => (
          <li key={m.id}>
            <b>{m.name}</b>
            <span>Joined {m.joined}</span>
            <ConfirmButton
              action={() => removeMember(classId, m.id)}
              className="btn btn--ghost btn--icon btn--sm"
              label={`Remove ${m.name}`}
              title={`Remove ${m.name}?`}
              body={
                <>
                  <p>Their name and results leave your lists, and they can no longer take this class&apos;s tests. Their own learning in Mindspark is not touched.</p>
                  <p>They could join again with the code. To stop that, make a new code in Settings.</p>
                </>
              }
              confirm="Remove"
              danger
            >
              <UserMinus size={18} aria-hidden />
            </ConfirmButton>
          </li>
        ))}
      </ol>
    </section>
  );
}
