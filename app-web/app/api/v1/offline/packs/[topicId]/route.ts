import type { NextRequest } from "next/server";
import { offlineAccess, refused } from "@/lib/server/offline/access";
import { buildPack } from "@/lib/server/offline/pack";
import { compactReply } from "@/lib/server/offline/reply";

/**
 * One topic to keep on the device, answers included (docs/offline-design.md §2). `x-offline-owner` says whose it is, so a
 * page left open while somebody else signed in does not keep it under the wrong name.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ topicId: string }> }) {
  const access = await offlineAccess("packs");
  if (!access.ok) return refused(access);
  const pack = buildPack((await params).topicId, access.profile);
  if (!pack) return Response.json({ reason: "missing" }, { status: 404 });
  const etag = `"${pack.version}"`;
  const headers = { etag, "cache-control": "private, no-store", "x-offline-owner": access.owner };
  // A proxy that compresses the reply marks its tag as weak; it is the same version all the same.
  const known = (request.headers.get("if-none-match") ?? "").split(",").map((tag) => tag.trim().replace(/^W\//, ""));
  if (known.includes(etag)) return new Response(null, { status: 304, headers });
  return compactReply(request, pack, headers);
}
