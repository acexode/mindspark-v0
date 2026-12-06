import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { trimHistory, type ChatMessage } from "@/lib/domain/materials/chat";
import type { MaterialQuestion } from "@/lib/domain/materials/questions";
import { MAX_MATERIALS, MAX_QUESTIONS } from "@/lib/domain/materials/limits";
import { planSections } from "@/lib/domain/materials/sections";
import type { TopicSpec } from "@/lib/domain/materials/topic";

/**
 * A student's own study materials and what was generated from them. File-backed per profile, behind a narrow
 * interface in the same spirit as the profile store, so a database can replace it without touching a page.
 * Every function takes the profile id explicitly: callers resolve it from the session, and tests pass their own.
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

function dataDir(): string {
  return path.join(process.env.MINDSPARK_DATA_DIR ?? path.join(process.cwd(), ".dev-data"), "materials");
}

const fileFor = (profileId: string) => path.join(dataDir(), `${profileId.replace(/[^A-Za-z0-9_-]/g, "")}.json`);

function readAll(profileId: string): StoredMaterial[] {
  const file = fileFor(profileId);
  if (!existsSync(file)) return [];
  try {
    return JSON.parse(readFileSync(file, "utf-8")) as StoredMaterial[];
  } catch {
    return [];
  }
}

function writeAll(profileId: string, materials: StoredMaterial[]): void {
  mkdirSync(dataDir(), { recursive: true });
  writeFileSync(fileFor(profileId), `${JSON.stringify(materials, null, 2)}\n`, { mode: 0o600 });
}

export function listMaterials(profileId: string): StoredMaterial[] {
  return readAll(profileId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getMaterial(profileId: string, id: string): StoredMaterial | null {
  return readAll(profileId).find((m) => m.id === id) ?? null;
}

export type NewMaterial = Pick<StoredMaterial, "title" | "source" | "fileName" | "text" | "totalChars" | "usedChars" | "truncated"> & { topic?: TopicSpec };

export function createMaterial(profileId: string, input: NewMaterial): { ok: true; material: StoredMaterial } | { ok: false; reason: "full" } {
  const all = readAll(profileId);
  if (all.length >= MAX_MATERIALS) return { ok: false, reason: "full" };
  const material: StoredMaterial = {
    ...input,
    id: `m-${crypto.randomUUID().slice(0, 12)}`,
    createdAt: new Date().toISOString(),
    chat: [],
    questions: [],
    attempts: {},
  };
  writeAll(profileId, [...all, material]);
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

export function saveOutputs(profileId: string, id: string, patch: OutputPatch): StoredMaterial | null {
  const all = readAll(profileId);
  const index = all.findIndex((m) => m.id === id);
  if (index === -1) return null;
  const current = all[index];
  const next: StoredMaterial = {
    ...current,
    ...(patch.explanation !== undefined ? { explanation: patch.explanation } : {}),
    ...(patch.guide !== undefined ? guideFields(patch.guide) : {}),
    ...(patch.questions !== undefined ? { questions: patch.questions.slice(0, MAX_QUESTIONS), attempts: {} } : {}),
  };
  all[index] = next;
  writeAll(profileId, all);
  return next;
}

export function recordAttempt(profileId: string, id: string, questionId: string, correct: boolean): void {
  const all = readAll(profileId);
  const material = all.find((m) => m.id === id);
  if (!material || !material.questions.some((q) => q.id === questionId)) return;
  material.attempts = { ...material.attempts, [questionId]: correct };
  writeAll(profileId, all);
}

/** Adds one exchange to the material's conversation, keeping only the most recent messages. */
export function appendChat(profileId: string, id: string, exchange: ChatMessage[]): void {
  const all = readAll(profileId);
  const material = all.find((m) => m.id === id);
  if (!material) return;
  material.chat = trimHistory([...(material.chat ?? []), ...exchange]);
  writeAll(profileId, all);
}

export function clearChat(profileId: string, id: string): void {
  const all = readAll(profileId);
  const material = all.find((m) => m.id === id);
  if (!material) return;
  material.chat = [];
  writeAll(profileId, all);
}

export function deleteMaterial(profileId: string, id: string): boolean {
  const all = readAll(profileId);
  const next = all.filter((m) => m.id !== id);
  if (next.length === all.length) return false;
  writeAll(profileId, next);
  return true;
}

/** A student who resets their profile must not leave their documents behind. */
export function clearMaterialsFor(profileId: string): void {
  rmSync(fileFor(profileId), { force: true });
}
