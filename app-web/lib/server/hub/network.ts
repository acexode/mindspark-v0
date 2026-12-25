import "server-only";
import { hostname, networkInterfaces } from "node:os";
import { headers } from "next/headers";
import { serverAddresses, type ServerAddress } from "@/lib/domain/school-server/address";

/** Every address this computer has on a network, likeliest first. */
export function thisComputer(): { name: string; addresses: ServerAddress[] } {
  const cards = Object.entries(networkInterfaces()).flatMap(([name, list]) => (list ?? []).filter((i) => i.family === "IPv4" && !i.internal).map((i) => ({ name, address: i.address })));
  return { name: hostname(), addresses: serverAddresses(cards) };
}

/** The port browsers reach us on: what the page was asked for with. */
export async function serverPort(): Promise<number> {
  const host = (await headers()).get("host") ?? "";
  return Number(/:(\d+)$/.exec(host)?.[1] ?? 80);
}
