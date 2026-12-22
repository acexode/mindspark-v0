import type { Route } from "next";
import { redirect } from "next/navigation";
import { Hall } from "@/features/arena-live/hall/hall";
import { WORLDS } from "@/features/arena-live/worlds/meta";
import { WORLD_IDS } from "@/lib/domain/arena-live/types";
import { readArena } from "@/lib/domain/arena/types";
import { arenaPlayer } from "@/lib/server/arena/access";

export const metadata = { title: "Arena — Mindspark" };
export const dynamic = "force-dynamic";

/** The way in to every world. Links from before there was more than one still carry a subject, and go to Blackout's map. */
export default async function ArenaPage({ searchParams }: { searchParams: Promise<{ subject?: string; topic?: string }> }) {
  const [player, query] = await Promise.all([arenaPlayer(), searchParams]);
  if (!player) redirect("/onboarding");
  if (query.subject) redirect(`/arena/blackout?${new URLSearchParams({ subject: query.subject, ...(query.topic && { topic: query.topic }) })}` as Route);

  const arena = readArena(player.profile.arena);
  const records: Record<string, string> = {};
  for (const id of WORLD_IDS) {
    const r = arena.worlds[id];
    if (r) records[id] = `${WORLDS[id].stat(r.total)}, ${r.wins} ${r.wins === 1 ? "win" : "wins"}`;
  }
  const lit = Object.values(arena.grid).filter((c) => c.light > 0).length;
  if (lit) records.blackout = `${lit} ${lit === 1 ? "city" : "cities"} with light`;
  const last = WORLD_IDS.filter((id) => arena.worlds[id]).sort((a, b) => arena.worlds[b]!.at.localeCompare(arena.worlds[a]!.at))[0];
  return <Hall records={records} start={last ?? "regatta"} />;
}
