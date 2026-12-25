import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import type { SentNotice } from "@/lib/server/notices/send";
import { takeNoticeBack } from "../server/notice-actions";

/** What the school has sent. How many opened each, and never who. */
export function SentList({ schoolId, notices }: { schoolId: string; notices: SentNotice[] }) {
  return (
    <ul className="ntc-sent">
      {notices.map((n) => (
        <li key={n.id} data-gone={n.takenBack ? true : undefined}>
          <div>
            <h2>{n.title}</h2>
            <p>
              {n.to}. {n.by}, {n.when}
            </p>
            <details>
              <summary>Read it</summary>
              <p className="ntc-text-only">{n.body}</p>
            </details>
          </div>
          <p className="ntc-sent__state">{n.takenBack ? `Taken back ${n.takenBack}` : n.opened}</p>
          {!n.takenBack && (
            <ConfirmButton
              action={takeNoticeBack.bind(null, schoolId, n.id)}
              label={`Take back “${n.title}”`}
              title="Take this notice back?"
              body={
                <>
                  <p>It disappears for everyone at once. Anyone who has read it already may remember it, so send a new one if something in it was wrong.</p>
                  <p>It stays in this list, marked as taken back.</p>
                </>
              }
              confirm="Take it back"
              danger
            >
              Take back
            </ConfirmButton>
          )}
        </li>
      ))}
    </ul>
  );
}
