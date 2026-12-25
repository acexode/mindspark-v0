import type { OfflineState } from "./types";

/** One store for the page, read by `useOffline`. */
export const INITIAL: OfflineState = { supported: null, online: true, saved: [], waiting: 0, busy: [], lastSent: null, problem: null };

let state: OfflineState = INITIAL;
const listeners = new Set<() => void>();

export const getState = (): OfflineState => state;

export function setState(change: Partial<OfflineState> | ((current: OfflineState) => Partial<OfflineState>)): void {
  const next = typeof change === "function" ? change(state) : change;
  if ((Object.keys(next) as (keyof OfflineState)[]).every((key) => Object.is(state[key], next[key]))) return;
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
