import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { WORLD_IDS } from "@/lib/domain/arena-live/types";
import { arenaPlayer } from "@/lib/server/arena/access";
import { openRoom } from "@/lib/server/arena-live/play";

const Body = z.object({ world: z.enum(WORLD_IDS), subjectId: z.string().max(120), topicId: z.string().max(160).optional(), solo: z.boolean().optional() });

/** Opens a live room. The student who opens it is its host. */
export async function POST(request: NextRequest) {
  const player = await arenaPlayer();
  if (!player) return NextResponse.json({ error: "Set up your profile first." }, { status: 401 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "That room could not be set up." }, { status: 400 });
  const out = await openRoom(player.profileId, player.profile, body.data);
  return NextResponse.json(out, { status: "error" in out ? 422 : 201 });
}
