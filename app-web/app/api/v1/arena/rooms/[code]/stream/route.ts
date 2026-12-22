import type { NextRequest } from "next/server";
import { readCode } from "@/lib/domain/arena-live/names";
import { liveView, seatOf } from "@/lib/server/arena-live/play";
import { keepAlive } from "@/lib/server/arena-live/store";
import { streamRoom } from "@/lib/server/arena-live/stream";
import { currentSessionId } from "@/lib/server/profile/store";

export const dynamic = "force-dynamic";
/** Hosted functions stop a long response; the browser reconnects by itself and is sent the whole view again. */
export const maxDuration = 300;

/** The live view of a room for one player, as server-sent events. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const [profileId, { code: raw }] = await Promise.all([currentSessionId(), params]);
  const code = readCode(raw);
  const seat = profileId && code ? await seatOf(profileId, code) : null;
  // 204 tells an EventSource to stop trying.
  if (!code || !seat) return new Response(null, { status: 204 });
  const { playerId } = seat;
  await keepAlive(code, playerId);
  return streamRoom(request, code, {
    view: (room) => (room.players.some((p) => p.id === playerId && !p.left) ? liveView(room, playerId) : null),
    alive: () => keepAlive(code, playerId),
  });
}
