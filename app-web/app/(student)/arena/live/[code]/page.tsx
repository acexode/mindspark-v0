import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Route } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { RoomDoor } from "@/features/arena-live/hall/room-door";
import { LiveRoom } from "@/features/arena-live/room/live-room";
import { readCode } from "@/lib/domain/arena-live/names";
import { arenaPlayer } from "@/lib/server/arena/access";
import { enterRoom, liveView, roomFront, seatOf } from "@/lib/server/arena-live/play";
import { inviteLink } from "@/lib/server/invites/address";

export const metadata = { title: "Live room — Mindspark" };
export const dynamic = "force-dynamic";

/** Someone with a seat goes back to it. Anyone else is shown which room it is and asked: opening the address joins nothing. */
export default async function LiveRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const [{ code: raw }, player, head] = await Promise.all([params, arenaPlayer(), headers()]);
  if (!player) redirect("/onboarding");
  const code = readCode(raw);
  const front = code ? await roomFront(player.profileId, player.profile, code) : { error: "That is not a room code. It has five letters and numbers." };
  if ("error" in front) {
    return (
      <section className="page">
        <EmptyState title="That room is not open" description={front.error} actionLabel="Back to the Arena" actionHref={"/arena" as Route} />
      </section>
    );
  }
  if (!(await seatOf(player.profileId, code!))) return <RoomDoor {...front} />;
  await enterRoom(player.profileId, player.profile, code!);
  const seat = await seatOf(player.profileId, code!);
  if (!seat) redirect("/arena");
  return <LiveRoom key={code} first={liveView(seat.room, seat.playerId)} link={inviteLink(head, { kind: "room", code: code! })} />;
}
