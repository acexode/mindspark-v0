import "server-only";
import { gzipSync } from "node:zlib";

/**
 * JSON, compressed for a browser that takes it. `next start` compresses pages but not a route's reply, and a topic is
 * five times smaller this way: that is the student's data. Never stored by anything on the way.
 */
export function compactReply(request: Request, body: unknown, headers: Record<string, string> = {}): Response {
  const json = JSON.stringify(body);
  const all = { ...headers, "content-type": "application/json", "cache-control": "private, no-store", vary: "Accept-Encoding" };
  if (!takesGzip(request.headers.get("accept-encoding") ?? "")) return new Response(json, { headers: all });
  return new Response(new Uint8Array(gzipSync(json)), { headers: { ...all, "content-encoding": "gzip" } });
}

const takesGzip = (accepts: string): boolean =>
  accepts.split(",").some((entry) => {
    const [name, weight] = entry.split(";").map((part) => part.trim());
    return name === "gzip" && !(weight !== undefined && Number(weight.replace(/^q=/, "")) === 0);
  });
