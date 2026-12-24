"use server";

import { redirect } from "next/navigation";
import { readCode } from "@/lib/domain/arena-live/names";
import { arenaPlayer } from "@/lib/server/arena/access";
import { enterRoom } from "@/lib/server/arena-live/play";
import { dropInvite } from "@/lib/server/invites/keep";

export interface RoomJoinState {
  error?: string;
}

export type JoinAction = (previous: RoomJoinState, form: FormData) => Promise<RoomJoinState>;

/** Takes a seat in a live room. Only ever on a press of Join: opening a room's address asks first. */
export async function joinRoom(_previous: RoomJoinState, form: FormData): Promise<RoomJoinState> {
  const code = readCode(String(form.get("code") ?? "").slice(0, 20));
  if (!code) return { error: "A room code has five letters and numbers." };
  const player = await arenaPlayer();
  if (!player) redirect("/onboarding");
  const entered = await enterRoom(player.profileId, player.profile, code);
  if ("error" in entered) return { error: entered.error };
  await dropInvite();
  redirect(`/arena/live/${code}`);
}
