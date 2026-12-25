import "server-only";
import { createHash } from "node:crypto";
import { currentProfileId } from "@/lib/server/auth";
import { savesForOffline } from "@/lib/server/mode";

/**
 * Marks what is saved on a device as this student's. One way, because a guest's profile id is the key to their work: it
 * must never reach a page or a reply. The id is random and long, so the code cannot be worked back.
 */
export function ownerCode(profileId: string): string {
  return createHash("sha256").update(`mindspark-offline-owner:${profileId}`).digest("base64url").slice(0, 32);
}

/**
 * For a page: whose saved topics these are, or null when there are none to speak of (nobody here, an adult, or a copy of
 * Mindspark that does not save topics).
 */
export async function deviceOwner(): Promise<string | null> {
  const profileId = savesForOffline() ? await currentProfileId() : null;
  return profileId && ownerCode(profileId);
}
