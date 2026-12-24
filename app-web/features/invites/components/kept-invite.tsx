import Link from "next/link";
import { showInviteCode } from "@/lib/domain/invites/invite";
import { keptInvite } from "@/lib/server/invites/keep";

/** Above the sign-up and log-in forms, for someone who came from a QR code or a link: their code is safe. */
export async function KeptInvite() {
  const invite = await keptInvite();
  if (!invite) return null;
  return (
    <aside className="kept-invite" aria-label="Your invitation">
      <b className="num">{showInviteCode(invite)}</b>
      <p>
        {invite.kind === "school"
          ? "We’ve kept your school’s code. Log in to the account you already have, or make one, and you’ll see whose class it is before you join."
          : invite.kind === "class" ? "We’ve kept this class code. Once you’re in, you’ll see whose class it is before you join." : "We’ve kept this room code. Once you’re in, you can join the room."}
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
