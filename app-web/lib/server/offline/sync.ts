import "server-only";
import { z } from "zod";
import { clockSkew, earliestFor, eventTime } from "@/lib/domain/offline/clock";
import { offlineEventSchema, SYNC_BATCH, syncRequestSchema, type OfflineDevice, type OfflineEvent, type SyncResult } from "@/lib/domain/offline/types";
import { logEvidence } from "@/lib/server/evidence/store";
import { updateProfileById } from "@/lib/server/profile/store";
import { Applying } from "./apply";
import { ownerCode } from "./owner";

/** Devices remembered per student. The one not heard from for longest makes room. */
export const MAX_DEVICES = 10;

/** The envelope must be right. Each event is checked by itself: one bad one must not hold up everything behind it. */
const envelopeSchema = syncRequestSchema.extend({ events: z.array(z.unknown()).max(SYNC_BATCH) });
const numbered = z.object({ seq: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) });

export type SyncOutcome = { ok: true; result: SyncResult } | { ok: false; reason: "invalid" | "other-owner" | "signed-out" };

interface Numbered {
  seq: number;
  /** Null when we cannot read it. */
  event: OfflineEvent | null;
}

function inOrder(raw: readonly unknown[]): Numbered[] {
  return raw
    .flatMap((value) => {
      const number = numbered.safeParse(value);
      if (!number.success) return [];
      const event = offlineEventSchema.safeParse(value);
      return [{ seq: number.data.seq, event: event.success ? event.data : null }];
    })
    .sort((a, b) => a.seq - b.seq);
}

function withDevice(devices: Record<string, OfflineDevice>, id: string, device: OfflineDevice): Record<string, OfflineDevice> {
  const others = Object.entries(devices)
    .filter(([other]) => other !== id)
    .sort(([, a], [, b]) => b.seenAt.localeCompare(a.seenAt))
    .slice(0, MAX_DEVICES - 1);
  return Object.fromEntries([[id, device], ...others]);
}

/**
 * Takes what a device did while it was offline. The answers and the number of the last one taken are written together,
 * under the profile's lock, so sending the same batch again, or twice at once from two tabs, counts it once.
 */
export async function syncOffline(profileId: string, body: unknown, now = new Date()): Promise<SyncOutcome> {
  const parsed = envelopeSchema.safeParse(body);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const { owner, device: deviceId, clock, events: raw } = parsed.data;
  // Somebody else is signed in on this phone now. Nothing is taken, and the device keeps it for its owner.
  if (owner !== ownerCode(profileId)) return { ok: false, reason: "other-owner" };

  const events = inOrder(raw);
  const skew = clockSkew(clock, now);
  let applying!: Applying;
  let upTo = 0;
  const saved = await updateProfileById(profileId, (profile) => {
    const devices = profile.offline?.devices ?? {};
    const known = devices[deviceId];
    const earliest = earliestFor(known, now);
    applying = new Applying(profile, known?.sessions);
    // A number that cannot be read cannot be asked for again either, so it is counted here and forgotten.
    applying.tally.skipped += raw.length - events.length;
    upTo = known?.seq ?? 0;
    let last = earliest;
    for (const { seq, event } of events) {
      if (seq <= upTo) continue;
      upTo = seq;
      if (!event) {
        applying.tally.skipped += 1;
        continue;
      }
      last = eventTime(event.at, skew, earliest, now);
      applying.take({ ...event, when: last });
    }
    // A full batch means more is on its way, from the same time offline.
    const device: OfflineDevice = {
      seq: upTo,
      seenAt: now.toISOString(),
      ...(raw.length === SYNC_BATCH ? { from: last.toISOString() } : {}),
      ...(Object.keys(applying.sessions).length > 0 ? { sessions: applying.sessions } : {}),
    };
    return { ...applying.profile, offline: { devices: withDevice(devices, deviceId, device) } };
  });
  if (!saved) return { ok: false, reason: "signed-out" };
  await logEvidence(profileId, applying.evidence);
  return { ok: true, result: { upTo, ...applying.tally, opened: applying.opened() } };
}
