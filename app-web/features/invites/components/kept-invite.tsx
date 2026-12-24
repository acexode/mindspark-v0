import Link from "next/link";
import { showInviteCode, type InviteKind } from "@/lib/domain/invites/invite";
import { keptInvite } from "@/lib/server/invites/keep";

const WORDS: Record<InviteKind, string> = {
  class: "We’ve kept this class code. Once you’re in, you’ll see whose class it is before you join.",
  room: "We’ve kept this room code. Once you’re in, you can join the room.",
  staff: "We’ve kept your staff invitation. Once you’re in, you’ll see which school it’s from before you join.",
  family: "We’ve kept your family code. Once you’re in, you’ll see whose it is before you’re linked.",
  school: "We’ve kept your school’s code. Log in to the account you already have, and you’ll see which school it’s from before you join.",
};

/** Above the sign-up and log-in forms, for someone who came from a QR code or a link: their code is safe. */
export async function KeptInvite() {
  const invite = await keptInvite();
  if (!invite) return null;
  return (
    <aside className="kept-invite" aria-label="Your invitation">
      <b className="num">{showInviteCode(invite)}</b>
      <p>
        {WORDS[invite.kind]}
        {invite.kind === "room" && (
          <>
            {" "}
            <Link href="/onboarding?guest=1">Play as a guest</Link>
          </>
        )}
      </p>
    </aside>
  );
}
