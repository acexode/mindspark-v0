import "server-only";
import { networkInterfaces } from "node:os";
import { invitePath, type Invite } from "@/lib/domain/invites/invite";

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** This computer's address on its own network, for a school hub or a laptop sharing its Wi-Fi. */
function networkAddress(): string | null {
  const all = Object.values(networkInterfaces()).flatMap((list) => list ?? []);
  const usable = all.filter((i) => i.family === "IPv4" && !i.internal && !i.address.startsWith("169.254."));
  return (usable.find((i) => i.address.startsWith("192.168.")) ?? usable[0])?.address ?? null;
}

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
