import { createHash, randomBytes } from "node:crypto";
import http, { type IncomingMessage } from "node:http";
import { hostname } from "node:os";

/**
 * Stands in front of a school server (and a laptop), before Next sees a request. There is no proxy there, so whatever a
 * browser says about where it comes from is made up: those headers are dropped, and Next then writes the real address of
 * the connection itself, which the sign-in limits count by.
 *
 * It also notes two things only the connection can tell: whether the request comes from this computer itself, and how many
 * people have used it lately. The first is passed on in a header that carries a secret made when the server starts, so
 * nobody on the Wi-Fi can say it for themselves.
 */
const HERE = "x-mindspark-here";
const CLAIMS = ["x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-forwarded-port", "x-real-ip", "forwarded", HERE];
/** Long enough to read a page of a lesson. */
export const LATELY_MS = 10 * 60_000;
const MAX_REMEMBERED = 5_000;

interface DoorState {
  secret: string;
  /** A hash of each browser's session, and when it last asked for something. In memory only. */
  seen: Map<string, number>;
}
const key = Symbol.for("mindspark.hub.door");
const holder = globalThis as typeof globalThis & { [key]?: DoorState };

const plain = (address: string | undefined) => (address ?? "").replace(/^::ffff:/, "");
const LOOPBACK = /^(127\.|::1$)/;

/** The page was asked for by name or number of this computer, not by some website's name that was pointed at it. */
function askedForUs(host: string | undefined): boolean {
  const name = (host ?? "").replace(/:\d+$/, "").toLowerCase();
  return name === "localhost" || name === "[::1]" || name === hostname().toLowerCase() || /^\d{1,3}(\.\d{1,3}){3}$/.test(name);
}

export function comesFromHere(request: Pick<IncomingMessage, "headers"> & { socket: { remoteAddress?: string; localAddress?: string } }): boolean {
  const from = plain(request.socket.remoteAddress);
  // Opened by this computer's own network address, both ends of the connection are the same.
  return from !== "" && askedForUs(request.headers.host) && (LOOPBACK.test(from) || from === plain(request.socket.localAddress));
}

const SESSION = /(?:^|;\s*)(?:mindspark\.session_token|mindspark-session)=([^;]+)/;

function note(state: DoorState, cookie: string | undefined, now: number): void {
  const session = SESSION.exec(cookie ?? "")?.[1];
  if (!session) return;
  const who = createHash("sha256").update(session).digest("base64url").slice(0, 22);
  state.seen.delete(who);
  state.seen.set(who, now);
  if (state.seen.size > MAX_REMEMBERED) state.seen.delete(state.seen.keys().next().value!);
}

export function screenRequest(state: DoorState, request: IncomingMessage, now = Date.now()): void {
  // Behind a proxy of the school's own (for https), its headers are the truth and nothing can be told from the connection.
  if (process.env.MINDSPARK_TRUSTED_PROXY_HOPS) delete request.headers[HERE];
  else {
    for (const name of CLAIMS) delete request.headers[name];
    if (comesFromHere(request)) request.headers[HERE] = state.secret;
  }
  note(state, request.headers.cookie, now);
}

/** Once, as the server starts (instrumentation.ts). */
export function openDoor(): void {
  if (holder[key]) return;
  const state: DoorState = (holder[key] = { secret: randomBytes(24).toString("base64url"), seen: new Map() });
  const emit = http.Server.prototype.emit as (this: http.Server, event: string | symbol, ...args: unknown[]) => boolean;
  http.Server.prototype.emit = function (this: http.Server, event: string | symbol, ...args: unknown[]) {
    if (event === "request") screenRequest(state, args[0] as IncomingMessage);
    return emit.call(this, event, ...args);
  } as typeof http.Server.prototype.emit;
}

/** False whenever it can't be told, so a server started some other way gives nobody more than they should have. */
export function saysFromHere(headers: Pick<Headers, "get">): boolean {
  const secret = holder[key]?.secret;
  return secret !== undefined && headers.get(HERE) === secret;
}

export function peopleLately(now = Date.now()): number {
  let count = 0;
  for (const at of holder[key]?.seen.values() ?? []) if (now - at <= LATELY_MS) count += 1;
  return count;
}
