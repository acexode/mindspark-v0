import { z } from "zod";
import { evidenceEventSchema } from "@/lib/domain/evidence/types";
import { MAX_MATERIALS, MAX_QUESTIONS } from "@/lib/domain/materials/limits";
import { MAX_STORED_CHARS } from "@/lib/domain/materials/sections";
import { boardSchema } from "@/lib/domain/board/schema";
import { profileSchema } from "./profile-schema";

/**
 * Version 1 of what a `.mindspark` file holds. Written by `collect.ts`, read back by `restore.ts`, checked here.
 *
 * Never in it: the password or its hash, sessions, the student's own tutor API key, or anything about another
 * student. `account` is for the student's own information (the right to see what we hold) and is never restored:
 * an import always goes into the account that is signed in.
 */
const id = z.string().min(1).max(200);
const iso = z.string().min(10).max(40);
/** Kept sessions per store; the stores keep 20, the ceiling leaves room for that to grow. */
const MAX_SESSIONS = 100;
/** Far above a real student's log (compaction folds old events into summaries). */
export const MAX_EVENTS = 500_000;

const materialQuestion = z.object({
  id,
  stem: z.string().max(4_000),
  options: z.array(z.string().max(1_000)).min(2).max(8),
  correctIndex: z.number().int().min(0).max(7),
  explanation: z.string().max(8_000),
  evidence: z.string().max(8_000),
});

const chatMessage = z.object({ role: z.enum(["student", "tutor"]), text: z.string().max(40_000) });

const material = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,60}$/),
  title: z.string().max(200),
  source: z.enum(["paste", "txt", "md", "docx", "pdf", "topic"]),
  fileName: z.string().max(260).optional(),
  createdAt: iso,
  text: z.string().max(MAX_STORED_CHARS),
  totalChars: z.number().int().nonnegative(),
  usedChars: z.number().int().nonnegative(),
  truncated: z.boolean(),
  explanation: z.string().max(200_000).optional(),
  topic: z.record(z.string(), z.unknown()).optional(),
  chat: z.array(chatMessage).max(100).optional(),
  questions: z.array(materialQuestion).max(MAX_QUESTIONS),
  attempts: z.record(z.string().max(200), z.boolean()),
});

/** Exam and teach-back sessions: the fields storage relies on are checked, the rest travels as written. */
const session = z
  .object({ id, deadline: iso, submittedAt: iso.optional() })
  .passthrough()
  .refine((value) => JSON.stringify(value).length <= 2_000_000, "session too large");

export const SESSION_STORES = ["utme-mocks", "ssce-mocks", "teach-back", "homework", "igcse-papers"] as const;

/**
 * Version 4: viva and interview practice sessions (the document outline, questions, answers and feedback). The
 * fields storage relies on are checked; the rest travels as written. Absent in older files.
 */
export const MAX_EXPORTED_VIVA = 100;
const vivaSession = z
  .object({ id: z.string().regex(/^v-[A-Za-z0-9-]{1,40}$/), kind: z.string().max(40), createdAt: iso, status: z.enum(["ready", "live", "finished"]) })
  .passthrough()
  .refine((value) => JSON.stringify(value).length <= 1_000_000, "viva session too large");
/** Version 5: drawing boards, checked in full, since a board is painted straight from what it holds. */
export const MAX_EXPORTED_BOARDS = 200;
/** Version 6: a readable record of classes and class-test marks. Nothing of anyone else's, and nothing to restore. */
const classRecord = z.object({
  name: z.string().max(200),
  teacher: z.string().max(200),
  school: z.string().max(200).optional(),
  joinedAs: z.string().max(200),
  tests: z.array(z.object({ title: z.string().max(200), subject: z.string().max(200), closedAt: iso, right: z.number().int().min(0), total: z.number().int().min(1) })).max(2_000),
});
export type SessionStoreName = (typeof SESSION_STORES)[number];

export const payloadV1Schema = z.object({
  profile: profileSchema,
  evidence: z.array(evidenceEventSchema).max(MAX_EVENTS),
  materials: z.array(material).max(MAX_MATERIALS),
  sessions: z.object({
    "utme-mocks": z.array(session).max(MAX_SESSIONS),
    "ssce-mocks": z.array(session).max(MAX_SESSIONS),
    "teach-back": z.array(session).max(MAX_SESSIONS),
    // Version 4: homework sessions (the questions, help and working; never the private answers).
    homework: z.array(session).max(MAX_SESSIONS),
    // Version 10: IGCSE papers with their answers, marks and ticks.
    "igcse-papers": z.array(session).max(MAX_SESSIONS),
  }),
  account: z.object({ kind: z.enum(["username", "email"]), signInName: z.string().max(320), createdAt: iso }).nullable(),
  // Version 4 (viva sessions).
  viva: z.array(vivaSession).max(MAX_EXPORTED_VIVA).optional(),
  // Version 5 (drawing boards).
  boards: z.array(boardSchema).max(MAX_EXPORTED_BOARDS).optional(),
  // Version 6 (classes, as a record).
  classes: z.array(classRecord).max(100).optional(),
});

export type ExportPayload = z.infer<typeof payloadV1Schema>;
export type ExportedSession = ExportPayload["sessions"][SessionStoreName][number];
