import type { Route } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { ClassScreen } from "@/features/arena-live/screen/class-screen";
import { readCode } from "@/lib/domain/arena-live/names";
import { arenaPlayer } from "@/lib/server/arena/access";
import { joinAddress } from "@/lib/server/arena-live/links";
import { hostScreen } from "@/lib/server/arena-live/play";
import { inviteLink } from "@/lib/server/invites/address";
import { getRoom } from "@/lib/server/arena-live/store";

export const metadata = { title: "Big screen — Mindspark" };
export const dynamic = "force-dynamic";

/** A room for a projector or a TV. Only its host can open it, and opening it takes no seat. */
export default async function ClassScreenPage({ params }: { params: Promise<{ code: string }> }) {
  const [{ code: raw }, player, head] = await Promise.all([params, arenaPlayer(), headers()]);
  if (!player) redirect("/onboarding");
  const code = readCode(raw);
  const room = code ? await getRoom(code) : null;
  const first = room && hostScreen(room, player.profileId);
  if (!first) {
    return (
      <section className="page">
        <EmptyState title="Only the host can open the big screen" description="Open a room yourself, then choose “Show on the big screen” in its lobby. If someone gave you a code, type it in the Arena to join them." actionLabel="Back to the Arena" actionHref={"/arena" as Route} />
      </section>
    );
  }
  return <ClassScreen key={code} first={first} address={joinAddress(head)} link={inviteLink(head, { kind: "room", code: code! })} />;
}
