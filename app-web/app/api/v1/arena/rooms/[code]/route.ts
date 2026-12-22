import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { BOT_LEVELS } from "@/lib/domain/arena-live/act";
import { readCode } from "@/lib/domain/arena-live/names";
import { WORLD_IDS } from "@/lib/domain/arena-live/types";
import { currentSessionId } from "@/lib/server/profile/store";
import { collect, playRoom } from "@/lib/server/arena-live/play";

const id = z.string().max(40);
const team = z.number().int().min(0).max(3);
const Action = z.discriminatedUnion("do", [
  z.object({ do: z.literal("team"), team, player: id.optional() }),
  z.object({ do: z.literal("shuffle") }),
  z.object({ do: z.literal("teams"), count: z.number().int() }),
  z.object({ do: z.literal("world"), world: z.enum(WORLD_IDS) }),
  z.object({ do: z.literal("add-bot"), team, level: z.enum(BOT_LEVELS) }),
  z.object({ do: z.literal("remove"), player: id }),
  z.object({ do: z.literal("rename") }),
  z.object({ do: z.literal("start") }),
  z.object({ do: z.literal("again") }),
  z.object({ do: z.literal("leave") }),
  z.object({ do: z.literal("choose"), value: z.string().max(40) }),
  z.object({ do: z.literal("next") }),
  z.object({ do: z.literal("answer"), n: z.number().int(), optionId: z.string().regex(/^[a-h]$/) }),
  z.object({ do: z.literal("ready") }),
  z.object({ do: z.literal("cheer"), index: z.number().int().min(0) }),
  z.object({ do: z.literal("collect") }),
]);

/** One action in a live room. Replies with the player's own view, so their screen moves before the stream catches up. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const [profileId, { code: raw }] = await Promise.all([currentSessionId(), params]);
  const code = readCode(raw);
  if (!profileId || !code) return NextResponse.json({ error: "That room has closed." }, { status: 404 });
  const action = Action.safeParse(await request.json().catch(() => null));
  if (!action.success) return NextResponse.json({ error: "That could not be done." }, { status: 400 });
  if (action.data.do === "collect") return NextResponse.json(await collect(profileId, code));
  const out = await playRoom(profileId, code, action.data);
  return NextResponse.json(out, { status: "error" in out ? 409 : 200 });
}
