"use client";

import { useEffect, useSyncExternalStore } from "react";
import { getState, INITIAL, setState, subscribe } from "./state";
import type { OfflineState } from "./types";
import { wake } from "./wake";

/**
 * Studying offline, from the browser's side: the only door for screens (docs/offline-design.md §2).
 *
 * A whole-topic practice opens the next topic when it has at least CHECKPOINT_ANSWERS different questions, or every one
 * there is in the lessons it covers (lib/domain/offline/checkpoint.ts). Send its answers with one `session`, then
 * `finished`. Screens must not load any part of /offline lazily: only what the page itself names is kept on the device.
 */
export type { NewOfflineEvent, OfflineState, SavedTopic } from "./types";
export { removeTopics, saveTopics } from "./save";
export { findTopic, isOpen, practised, readTopic, record } from "./queue";
export { sendNow } from "./send";
export { forgetDevice } from "./forget";

export function useOffline(): OfflineState {
  useEffect(() => void wake(), []);
  return useSyncExternalStore(subscribe, getState, () => INITIAL);
}

export function dismissSent(): void {
  setState({ lastSent: null });
}
