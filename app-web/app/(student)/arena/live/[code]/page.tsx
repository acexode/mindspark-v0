import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Route } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { LiveRoom } from "@/features/arena-live/room/live-room";
import { readCode } from "@/lib/domain/arena-live/names";
import { arenaPlayer } from "@/lib/server/arena/access";
import { inviteLinks } from "@/lib/server/arena-live/links";
import { enterRoom, liveView, seatOf } from "@/lib/server/arena-live/play";

export const metadata = { title: "Live room — Mindspark" };
export const dynamic = "force-dynamic";

/** A room's address is its invitation: opening it takes a seat. */
export default async function LiveRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const [{ code: raw }, player, head] = await Promise.all([params, arenaPlayer(), headers()]);
  if (!player) redirect("/onboarding");
  const code = readCode(raw);
  const entered = code ? await enterRoom(player.profileId, player.profile, code) : { error: "That is not a room code. It has five letters and numbers." };
  if ("error" in entered) {
    return (
      <section className="page">
        <EmptyState title="That room is not open" description={entered.error} actionLabel="Back to the Arena" actionHref={"/arena" as Route} />
      </section>
    );
  }
  const seat = await seatOf(player.profileId, code!);
  if (!seat) redirect("/arena");
  return <LiveRoom key={code} first={liveView(seat.room, seat.playerId)} links={inviteLinks(head.get("host"), head.get("x-forwarded-proto"), code!)} />;
}
