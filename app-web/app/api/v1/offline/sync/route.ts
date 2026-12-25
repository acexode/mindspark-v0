import type { NextRequest } from "next/server";
import { ensureProfileId } from "@/lib/server/auth";
import { offlineAccess, refused } from "@/lib/server/offline/access";
import { syncOffline } from "@/lib/server/offline/sync";

/** A full batch of the longest events is well under this. */
const MAX_BYTES = 256 * 1024;
const STATUS = { invalid: 400, "other-owner": 409, "signed-out": 401 } as const;

/** Takes what a device did while it was offline. Safe to send again: only what is new counts. */
export async function POST(request: NextRequest) {
  const access = await offlineAccess("sync");
  if (!access.ok) return refused(access);
  const fail = (reason: string, status: number) => Response.json({ reason }, { status, headers: { "cache-control": "no-store" } });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return fail("too-big", 413);
  const text = await request.text();
  if (text.length > MAX_BYTES) return fail("too-big", 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return fail("invalid", 400);
  }
  const outcome = await syncOffline(access.profileId, body);
  if (!outcome.ok) return fail(outcome.reason, STATUS[outcome.reason]);
  // Someone who studies mostly offline must stay signed in too: this is the save that keeps their session alive.
  await ensureProfileId();
  return Response.json(outcome.result, { headers: { "cache-control": "no-store" } });
}
