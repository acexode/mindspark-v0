import "server-only";
import { invitePath, type Invite } from "@/lib/domain/invites/invite";
import { chosenAddress } from "@/lib/domain/school-server/address";
import { thisComputer } from "@/lib/server/hub/network";
import { readServerSettings } from "@/lib/server/hub/settings";

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** This computer's address on its own network, for a school's server or a laptop sharing its Wi-Fi: the one somebody chose on the server page, or the likeliest. */
const networkAddress = (): string | null => chosenAddress(thisComputer().addresses, readServerSettings().address)?.address ?? null;

/**
 * Where others can reach this server: the host the page was asked for on. Opened as "localhost" nobody else could
 * follow a link, so the computer's address on the network is given instead; with no network there is none, and the
 * code alone is shown.
 */
export function reachable(head: Pick<Headers, "get">, network = networkAddress): string | null {
  const host = head.get("host");
  if (!host) return null;
  const local = LOCAL.exec(host);
  if (!local) return `${head.get("x-forwarded-proto")?.split(",")[0]?.trim() || "http"}://${host}`;
  const address = network();
  return address ? `http://${address}${local[2] ?? ""}` : null;
}

/** The link that goes in the QR code and on the clipboard. */
export function inviteLink(head: Pick<Headers, "get">, invite: Invite): string | undefined {
  const base = reachable(head);
  return base ? `${base}${invitePath(invite)}` : undefined;
}
