import "server-only";
import { networkInterfaces } from "node:os";

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** This computer's address on its own network, for a school hub or a laptop sharing its Wi-Fi. */
function networkAddress(): string | null {
  const all = Object.values(networkInterfaces()).flatMap((list) => list ?? []);
  const usable = all.filter((i) => i.family === "IPv4" && !i.internal && !i.address.startsWith("169.254."));
  return (usable.find((i) => i.address.startsWith("192.168.")) ?? usable[0])?.address ?? null;
}

/**
 * Where others can reach this server. Opened as "localhost" nobody else could follow a link, so the computer's address
 * on the network is given instead; with no network there is none, and the code alone is shown.
 */
function reachable(host: string | null, proto: string | null): string | null {
  if (!host) return null;
  const local = LOCAL.exec(host);
  if (!local) return `${proto ?? "http"}://${host}`;
  const address = networkAddress();
  return address ? `http://${address}${local[2] ?? ""}` : null;
}

export function inviteLinks(host: string | null, proto: string | null, code: string): string[] {
  const base = reachable(host, proto);
  return base ? [`${base}/arena/live/${code}`] : [];
}

/** The Arena's address as it is read off a board, where the code is then typed. */
export function joinAddress(host: string | null, proto: string | null): string | undefined {
  return reachable(host, proto)?.replace(/^https?:\/\//, "").concat("/arena");
}
