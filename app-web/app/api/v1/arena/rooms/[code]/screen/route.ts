import type { NextRequest } from "next/server";
import { readCode } from "@/lib/domain/arena-live/names";
import { hostScreen } from "@/lib/server/arena-live/play";
import { getRoom, markScreen } from "@/lib/server/arena-live/store";
import { streamRoom } from "@/lib/server/arena-live/stream";
import { currentSessionId } from "@/lib/server/profile/store";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** The room for its host's big screen, as server-sent events. It takes no seat; the room only notes that it is up. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const [profileId, { code: raw }] = await Promise.all([currentSessionId(), params]);
  const code = readCode(raw);
  const room = profileId && code ? await getRoom(code) : null;
  if (!profileId || !code || !room || !hostScreen(room, profileId)) return new Response(null, { status: 204 });
  await markScreen(code, true);
  return streamRoom(request, code, {
    view: (latest) => hostScreen(latest, profileId),
    alive: () => markScreen(code, true),
    closed: () => markScreen(code, false),
  });
}
