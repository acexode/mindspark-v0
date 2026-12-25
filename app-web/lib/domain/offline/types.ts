import { z } from "zod";
import type { Passage, PublicLesson, Question } from "@/lib/content/schema";
import type { RevisionCard } from "@/lib/content/revision-schema";

/**
 * The contract between the server and a device that studies offline (docs/offline-design.md). Both sides import it, so
 * nothing here may touch the server, the browser or the content loader.
 */
export const PACK_FORMAT = 1;

/** Question kinds a device can mark by itself. */
export const OFFLINE_QUESTION_TYPES = ["mcq", "true_false", "numeric", "short_answer"] as const;

/** A question with its key, cut down to what practice shows. Only ever inside a pack. */
export type PackQuestion = Pick<
  Question,
  "id" | "subtopicId" | "type" | "stem" | "options" | "difficulty" | "media" | "passageId" | "explanation" | "correctOptionId" | "correctValue" | "tolerance" | "distractorRationale"
>;

export interface PackLesson {
  subtopicId: string;
  /** Its part of the address: /learn/{subject}/{topic}/{slug}. */
  slug: string;
  name: string;
  /** Null when no lesson is written yet; its questions may still be practised. */
  lesson: PublicLesson | null;
}

export interface OfflinePack {
  format: typeof PACK_FORMAT;
  /** Topic id. */
  id: string;
  /** Changes when anything in the pack does. */
  version: string;
  subject: { id: string; slug: string; name: string; accentColor: string };
  topic: { slug: string; name: string; summary: string; order: number };
  lessons: PackLesson[];
  questions: PackQuestion[];
  /** Passage id to passage. */
  passages: Record<string, Passage>;
  revision: RevisionCard | null;
  /** Addresses of the pictures the pack uses, all on our own site. */
  assets: string[];
  /** The topic that opens this one, when it is still locked for the student. */
  lockedBy: { topicId: string; name: string } | null;
  /** Score, in percent, a whole-topic practice needs to open the next topic; null where nothing locks. */
  passMark: number | null;
}

/** GET /api/v1/offline/packs?subject={slug}: what can be saved, and what a saved copy is checked against. */
export interface PackListing {
  owner: string;
  packs: { id: string; version: string; name: string; subjectId: string; subjectSlug: string; topicSlug: string; bytes: number; lessons: number; questions: number }[];
}

const base = {
  /** Goes up by one with each event on this device, starting at 1. */
  seq: z.number().int().positive(),
  /** When it happened, by the device's clock (ISO). */
  at: z.string().datetime(),
};
const id = z.string().min(1).max(200);

export const offlineEventSchema = z.discriminatedUnion("k", [
  z.object({ ...base, k: z.literal("lesson"), sub: id }),
  z.object({
    ...base,
    k: z.literal("answer"),
    q: id,
    opt: z.string().regex(/^[a-h]$/).optional(),
    value: z.string().max(200).optional(),
    src: z.enum(["lesson", "practice"]),
    ms: z.number().int().nonnegative().optional(),
    conf: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    /** The practice it belongs to, so the server can score a whole-topic one. */
    session: z.string().max(60).optional(),
  }),
  /** A whole-topic practice was finished. The server works the score out from that session's answers. */
  z.object({ ...base, k: z.literal("finished"), topic: id, session: z.string().max(60) }),
]);
export type OfflineEvent = z.infer<typeof offlineEventSchema>;

export const SYNC_BATCH = 200;

/** POST /api/v1/offline/sync. Events in order of `seq`; a longer queue is sent in several goes. */
export const syncRequestSchema = z.object({
  owner: z.string().min(1).max(100),
  device: z.string().uuid(),
  /** What the device's clock says as it sends (ISO), so a clock that is wrong can be put right. */
  clock: z.string().datetime().optional(),
  events: z.array(offlineEventSchema).max(SYNC_BATCH),
});
export type SyncRequest = z.infer<typeof syncRequestSchema>;

export interface SyncResult {
  /** Everything up to this number is dealt with; the device may forget it. */
  upTo: number;
  answers: number;
  correct: number;
  lessons: number;
  xp: number;
  /** Names of topics these answers opened. */
  opened: string[];
  /** Events that could not be used (a question since withdrawn, for example). */
  skipped: number;
}

/** What each device has sent so far, kept on the profile so counting twice is impossible. */
export interface OfflineDevice {
  seq: number;
  /** ISO, server clock: the last time this device spoke to us. */
  seenAt: string;
  /** Set while a long queue is still arriving: the time of the last event taken, since the rest may be from soon after. */
  from?: string;
  /** Practices not finished yet: question id to whether it was right. A long practice can arrive in two goes. */
  sessions?: Record<string, Record<string, boolean>>;
}

/** Kept on the profile. Not in the export file: a device's count means nothing in another account. */
export interface OfflineRecord {
  devices: Record<string, OfflineDevice>;
}
