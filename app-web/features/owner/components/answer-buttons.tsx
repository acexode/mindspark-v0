"use client";

import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import { decide } from "@/features/owner/server/owner-actions";

interface Props {
  schoolId: string;
  name: string;
  /** Who signed the school up. */
  person: string;
  /** A school refused before. */
  again?: boolean;
}

/** The answer after the phone call. Both ask first: one opens the door to children's names, the other shuts someone out. */
export function AnswerButtons({ schoolId, name, person, again }: Props) {
  return (
    <div className="own-answer">
      {!again && (
        <ConfirmButton
          action={() => decide(schoolId, "refused")}
          className="btn btn--ghost btn--sm"
          label={`Don't approve ${name}`}
          title={`Don't approve ${name}?`}
          body={<p>{person} can no longer open the school. You can still approve it later: it stays in a list at the bottom of this page.</p>}
          confirm="Don't approve"
          danger
        >
          Don&apos;t approve
        </ConfirmButton>
      )}
      <ConfirmButton
        action={() => decide(schoolId, "approved")}
        className={again ? "btn btn--secondary btn--sm" : "btn btn--primary btn--sm"}
        label={`Approve ${name}`}
        title={`Approve ${name}?`}
        body={
          <>
            <p>Only do this once you have phoned the school and spoken to someone who knows {person}.</p>
            <p>They will be able to invite staff and add students straight away.</p>
          </>
        }
        confirm="Yes, approve it"
      >
        {again ? "Approve after all" : "Approve"}
      </ConfirmButton>
    </div>
  );
}
