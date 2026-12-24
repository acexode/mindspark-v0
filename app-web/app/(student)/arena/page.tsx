import { redirect } from "next/navigation";
import { Hall } from "@/features/arena-live/hall/hall";
import { readChosen } from "@/features/arena-live/hall/chosen";
import { WORLDS } from "@/features/arena-live/worlds/meta";
import { joinRoom } from "@/features/invites/server/room-actions";
import { WORLD_IDS } from "@/lib/domain/arena-live/types";
import { readArena } from "@/lib/domain/arena/types";
import { arenaPlayer } from "@/lib/server/arena/access";
import { liveSubjects } from "@/lib/server/arena-live/cards";

export const metadata = { title: "Arena — Mindspark" };
export const dynamic = "force-dynamic";

/** The way in to every world. A subject and topic in the address stay chosen, whichever world is picked. */
export default async function ArenaPage({ searchParams }: { searchParams: Promise<{ subject?: string; topic?: string }> }) {
  const [player, query] = await Promise.all([arenaPlayer(), searchParams]);
  if (!player) redirect("/onboarding");

  const arena = readArena(player.profile.arena);
  const records: Record<string, string> = {};
  for (const id of WORLD_IDS) {
    const r = arena.worlds[id];
    if (r) records[id] = `${WORLDS[id].stat(r.total)}, ${r.wins} ${r.wins === 1 ? "win" : "wins"}`;
  }
  const lit = Object.values(arena.grid).filter((c) => c.light > 0).length;
  if (lit) records.blackout = `${lit} ${lit === 1 ? "city" : "cities"} with light`;
  const last = WORLD_IDS.filter((id) => arena.worlds[id]).sort((a, b) => arena.worlds[b]!.at.localeCompare(arena.worlds[a]!.at))[0];
  return <Hall join={joinRoom} records={records} start={last ?? "regatta"} about={query.subject ? readChosen(liveSubjects(player.profile), query) : undefined} />;
}
