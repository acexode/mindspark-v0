"use client";

import type { OfflinePack, SyncResult } from "@/lib/domain/offline/types";
import type { NewOfflineEvent, OfflineState } from "./types";

export type { NewOfflineEvent, OfflineState, SavedTopic } from "./types";

// First version: the shapes only, so screens can be built against them. The working engine replaces these bodies.
const EMPTY: OfflineState = { supported: null, online: true, saved: [], waiting: 0, busy: [], lastSent: null, problem: null };

export function useOffline(): OfflineState {
  return EMPTY;
}
export async function saveTopics(_subjectSlug: string, _topicIds: string[]): Promise<void> {}
export async function removeTopics(_topicIds: string[]): Promise<void> {}
export async function readTopic(_topicId: string): Promise<OfflinePack | null> {
  return null;
}
export async function findTopic(_subjectSlug: string, _topicSlug: string): Promise<OfflinePack | null> {
  return null;
}
export async function isOpen(pack: OfflinePack): Promise<boolean> {
  return pack.lockedBy === null;
}
export async function record(_event: NewOfflineEvent): Promise<void> {}
export async function practised(_topicId: string): Promise<string[]> {
  return [];
}
export async function sendNow(): Promise<SyncResult | null> {
  return null;
}
export function dismissSent(): void {}
export async function forgetDevice(): Promise<{ unsent: number }> {
  return { unsent: 0 };
}
