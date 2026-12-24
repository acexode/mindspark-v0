import "server-only";
import { reachable } from "@/lib/server/invites/address";

/** The Arena's address as it is read off a board, where the code is then typed. */
export function joinAddress(head: Pick<Headers, "get">): string | undefined {
  return reachable(head)?.replace(/^https?:\/\//, "").concat("/arena");
}
