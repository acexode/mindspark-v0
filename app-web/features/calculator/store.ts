"use client";

import { useSyncExternalStore } from "react";
import { press, START, type Action, type Calculator } from "@/lib/domain/calculator/machine";
import { takeTheSide } from "@/lib/utils/side-tool";

/**
 * The one calculator of the app. It lives here and not in a page, so the sum, the angle setting and the paper roll are
 * still there on the next question. Nothing is saved: a reload clears it.
 */
interface Desk {
  calc: Calculator;
  open: boolean;
  /** Something to know about using one here, shown before the first sum. */
  note: string | null;
}

const CLOSED: Desk = { calc: START, open: false, note: null };
let desk = CLOSED;
const watchers = new Set<() => void>();
let giveUpSide: (() => void) | null = null;

function set(next: Partial<Desk>): void {
  desk = { ...desk, ...next };
  watchers.forEach((tell) => tell());
}
const subscribe = (tell: () => void) => {
  watchers.add(tell);
  return () => void watchers.delete(tell);
};

export const useDesk = () => useSyncExternalStore(subscribe, () => desk, () => CLOSED);
export const act = (action: Action) => set({ calc: press(desk.calc, action) });

export function closeCalculator(): void {
  giveUpSide?.();
  giveUpSide = null;
  if (desk.open) set({ open: false });
}
export function openCalculator(note: string | null = null): void {
  giveUpSide = takeTheSide(closeCalculator);
  set({ open: true, note });
}
