import { trimHistory, type ChatMessage } from "@/lib/domain/materials/chat";
import type { MaterialQuestion } from "@/lib/domain/materials/questions";
import { MAX_MATERIALS, MAX_QUESTIONS } from "@/lib/domain/materials/limits";
import { planSections } from "@/lib/domain/materials/sections";
import type { TopicSpec } from "@/lib/domain/materials/topic";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import { createDbMaterialRepo, createFileMaterialRepo } from "./material-repo";
import type { ProfileEraser } from "@/lib/server/erasure/types";

/**
 * A student's own study materials and what was generated from them, per profile, behind a narrow interface in
 * the same spirit as the profile store: `.dev-data/materials/` by default, the `materials` table with
 * `MINDSPARK_STORE=db`. Every function takes the profile id explicitly: callers resolve it from the session,
 * and tests pass their own.
 */
/** "topic" materials are study guides the app wrote from a topic; their text is empty until the guide has been generated. */
export type MaterialSource = "paste" | "txt" | "md" | "docx" | "pdf" | "topic";

export interface StoredMaterial {
  id: string;
  title: string;
  source: MaterialSource;
  fileName?: string;
  createdAt: string;
  /** The extracted text, up to the stored limit. */
  text: string;
  totalChars: number;
  /** How much of the text one run reads. Anything beyond is kept but not processed. */
  usedChars: number;
  truncated: boolean;
  explanation?: string;
  /** The settings a topic guide was written from. */
  topic?: TopicSpec;
  /** The student's questions about this material and the answers, newest last. */
  chat?: ChatMessage[];
  questions: MaterialQuestion[];
  /** question id -> whether the latest attempt was right. */
  attempts: Record<string, boolean>;
}

const repo = byMode({
  file: () => createFileMaterialRepo(fileDataDir),
  db: () => createDbMaterialRepo(getDb),
});

export async function listMaterials(profileId: string): Promise<StoredMaterial[]> {
  return (await repo().list(profileId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getMaterial(profileId: string, id: string): Promise<StoredMaterial | null> {
  return (await repo().list(profileId)).find((m) => m.id === id) ?? null;
}

export type NewMaterial = Pick<StoredMaterial, "title" | "source" | "fileName" | "text" | "totalChars" | "usedChars" | "truncated"> & { topic?: TopicSpec };

export async function createMaterial(profileId: string, input: NewMaterial): Promise<{ ok: true; material: StoredMaterial } | { ok: false; reason: "full" }> {
  if ((await repo().count(profileId)) >= MAX_MATERIALS) return { ok: false, reason: "full" };
  const material: StoredMaterial = {
    ...input,
    id: `m-${crypto.randomUUID().slice(0, 12)}`,
    createdAt: new Date().toISOString(),
    chat: [],
    questions: [],
    attempts: {},
  };
  await repo().insert(profileId, material);
  return { ok: true, material };
}

export interface OutputPatch {
  /** Replaces the saved explanation. */
  explanation?: string;
  /** Replaces the text of a topic guide (the generated study guide) and re-measures it. */
  guide?: string;
  /** Replaces the saved questions (and clears the old attempts, which belonged to them). */
  questions?: MaterialQuestion[];
}

function guideFields(guide: string): Pick<StoredMaterial, "text" | "totalChars" | "usedChars" | "truncated"> {
  const plan = planSections(guide);
  return { text: guide, totalChars: plan.totalChars, usedChars: plan.usedChars, truncated: plan.truncated };
}

export function saveOutputs(profileId: string, id: string, patch: OutputPatch): Promise<StoredMaterial | null> {
  return repo().modify(profileId, id, (current) => ({
    ...current,
    ...(patch.explanation !== undefined ? { explanation: patch.explanation } : {}),
    ...(patch.guide !== undefined ? guideFields(patch.guide) : {}),
    ...(patch.questions !== undefined ? { questions: patch.questions.slice(0, MAX_QUESTIONS), attempts: {} } : {}),
  }));
}

export async function recordAttempt(profileId: string, id: string, questionId: string, correct: boolean): Promise<void> {
  await repo().modify(profileId, id, (material) =>
    material.questions.some((q) => q.id === questionId) ? { ...material, attempts: { ...material.attempts, [questionId]: correct } } : null,
  );
}

/** Adds one exchange to the material's conversation, keeping only the most recent messages. */
export async function appendChat(profileId: string, id: string, exchange: ChatMessage[]): Promise<void> {
  await repo().modify(profileId, id, (material) => ({ ...material, chat: trimHistory([...(material.chat ?? []), ...exchange]) }));
}

export async function clearChat(profileId: string, id: string): Promise<void> {
  await repo().modify(profileId, id, (material) => ({ ...material, chat: [] }));
}

export function deleteMaterial(profileId: string, id: string): Promise<boolean> {
  return repo().remove(profileId, id);
}

/**
 * Puts materials back as they were (an import from another device), keeping their ids and dates. Ids already present
 * are skipped, and the per-student limit still holds.
 */
export async function restoreMaterials(profileId: string, materials: readonly StoredMaterial[]): Promise<number> {
  const existing = new Set((await repo().list(profileId)).map((m) => m.id));
  let room = MAX_MATERIALS - existing.size;
  let restored = 0;
  for (const material of materials) {
    if (room <= 0) break;
    if (existing.has(material.id)) continue;
    await repo().insert(profileId, material);
    existing.add(material.id);
    room -= 1;
    restored += 1;
  }
  return restored;
}

/** A student who resets their profile must not leave their documents behind. */
export function clearMaterialsFor(profileId: string): Promise<void> {
  return repo().clear(profileId);
}

/** Study lab's part in deleting a student (lib/server/erasure). */
export const materialsEraser: ProfileEraser = {
  name: "materials",
  holdsWhat: "study lab materials: the student's own notes and uploads, guides, questions and chat about them",
  tables: ["materials"],
  erase: clearMaterialsFor,
  holds: async (profileId) => (await listMaterials(profileId)).length > 0,
};
