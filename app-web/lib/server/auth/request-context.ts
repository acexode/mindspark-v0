import { cookies, headers } from "next/headers";

/** What the sign-in code needs to know about the browser's request: who is asking, from where, and with what cookies. */
export interface ClientRequest {
  /** The client address for rate limiting. */
  ip: string;
  /** The Origin (or Referer) the browser sent; checked against `expectedOrigin` for CSRF. */
  origin: string | null;
  /** This server's own origin as the browser sees it (from the Host header, or MINDSPARK_PUBLIC_URL). */
  expectedOrigin: string | null;
  userAgent: string | null;
  cookieHeader: string;
  secFetchSite: string | null;
}

/**
 * The client address. With no proxy, Next puts the socket address in `x-forwarded-for`; behind one proxy (a host's
 * load balancer), that proxy appends the real client last. Taking the last entry means a value the browser made up
 * itself (sent first) is never trusted. Set MINDSPARK_TRUSTED_PROXY_HOPS when there is more than one proxy.
 */
export function clientIp(forwardedFor: string | null, realIp: string | null, hops = Number(process.env.MINDSPARK_TRUSTED_PROXY_HOPS ?? 1)): string {
  const chain = (forwardedFor ?? "").split(",").map((part) => part.trim()).filter(Boolean);
  const index = chain.length - Math.max(1, hops);
  return chain[Math.max(0, index)] ?? realIp?.trim() ?? "unknown";
}

/** Just the client address (see clientIp). */
export async function requestIp(): Promise<string> {
  const h = await headers();
  return clientIp(h.get("x-forwarded-for"), h.get("x-real-ip"));
}

function originOf(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export async function clientRequest(): Promise<ClientRequest> {
  const h = await headers();
  const jar = await cookies();
  const publicUrl = originOf(process.env.MINDSPARK_PUBLIC_URL ?? null);
  const host = h.get("x-forwarded-host")?.split(",")[0]?.trim() || h.get("host");
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() || "http";
  return {
    ip: clientIp(h.get("x-forwarded-for"), h.get("x-real-ip")),
    origin: h.get("origin") ?? originOf(h.get("referer")),
    expectedOrigin: publicUrl ?? (host ? `${proto}://${host}` : null),
    userAgent: h.get("user-agent"),
    cookieHeader: jar
      .getAll()
      .map(({ name, value }) => `${name}=${encodeURIComponent(value)}`)
      .join("; "),
    secFetchSite: h.get("sec-fetch-site"),
  };
}
