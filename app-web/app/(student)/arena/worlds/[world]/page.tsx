import { notFound, redirect } from "next/navigation";
import { WorldSetup } from "@/features/arena-live/hall/world-setup";
import { WORLDS } from "@/features/arena-live/worlds/meta";
import { WORLD_IDS } from "@/lib/domain/arena-live/types";
import { readArena } from "@/lib/domain/arena/types";
import { arenaPlayer } from "@/lib/server/arena/access";
import { liveSubjects } from "@/lib/server/arena-live/cards";

export const dynamic = "force-dynamic";

type Params = Promise<{ world: string }>;
const find = async (params: Params) => {
  const { world } = await params;
  return WORLD_IDS.find((id) => id === world);
};

export async function generateMetadata({ params }: { params: Params }) {
  const id = await find(params);
  return { title: `${id ? WORLDS[id].name : "Arena"} — Mindspark` };
}

export default async function WorldPage({ params }: { params: Params }) {
  const [id, player] = await Promise.all([find(params), arenaPlayer()]);
  if (!id) notFound();
  if (!player) redirect("/onboarding");
  const mine = readArena(player.profile.arena).worlds[id];
  return <WorldSetup key={id} world={id} subjects={liveSubjects(player.profile)} record={mine && `You: ${WORLDS[id].stat(mine.total)} in ${mine.games} ${mine.games === 1 ? "game" : "games"}.`} />;
}
