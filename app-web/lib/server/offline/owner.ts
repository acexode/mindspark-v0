import "server-only";
import { createHash } from "node:crypto";

/**
 * Marks what is saved on a device as this student's. One way, because a guest's profile id is the key to their work: it
 * must never reach a page or a reply. The id is random and long, so the code cannot be worked back.
 */
export function ownerCode(profileId: string): string {
  return createHash("sha256").update(`mindspark-offline-owner:${profileId}`).digest("base64url").slice(0, 32);
}
