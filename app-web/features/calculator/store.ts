"use client";

import { useSyncExternalStore } from "react";
import { BASE_START, type BaseSum } from "@/lib/domain/calculator/bases";
import { press, START, type Action, type Calculator } from "@/lib/domain/calculator/machine";
import { SQUARE, type Frame } from "@/lib/domain/calculator/graph";
import { openIn, type ModeId } from "@/lib/domain/calculator/modes";
import type { Datum } from "@/lib/domain/calculator/statistics";
import { takeTheSide } from "@/lib/utils/side-tool";

/**
 * The one calculator of the app. It lives here and not in a page, so the mode, the sums and everything typed are still
 * there on the next question. Nothing is saved: a reload clears it.
 */
interface Desk {
  open: boolean;
  /** Something to know about using one here, shown before the first sum. */
  note: string | null;
  /** On an exam paper only what the exam allows is offered. */
  exam: boolean;
  /** Fills the window, with the history beside the keys. */
  full: boolean;
  mode: ModeId;
  /** The line of the Standard and Scientific modes, their history and memory. */
  calc: Calculator;
  /** Two graphs, and which one is being typed. */
  graph: { lines: [Calculator, Calculator]; on: 0 | 1; frame: Frame; /** Rule over what an inequality does not want, and leave the answer clear. */ unwanted: boolean };
  bases: BaseSum;
  data: Datum[];
  /** The number typed in a converter, and the units chosen in each. */
  amount: string;
  /** The amount is still the one a converter opens with: the first digit typed takes its place. */
  fresh: boolean;
  units: Partial<Record<ModeId, { from: string; to: string }>>;
  money: { /** What it is changed into, for a student outside the Nigerian curriculum: they choose both sides. */ base: string; currency: string; rate: string; toNaira: boolean };
}

const CLOSED: Desk = {
  open: false,
  note: null,
  exam: false,
  full: false,
  mode: "scientific",
  calc: START,
  graph: { lines: [START, START], on: 0, frame: SQUARE, unwanted: false },
  bases: BASE_START,
  data: [],
  amount: "1",
  fresh: true,
  units: {},
  money: { base: "Euro", currency: "US dollar", rate: "", toNaira: true },
};
let desk = CLOSED;
const watchers = new Set<() => void>();
let giveUpSide: (() => void) | null = null;

export function setDesk(next: Partial<Desk> | ((now: Desk) => Partial<Desk>)): void {
  desk = { ...desk, ...(typeof next === "function" ? next(desk) : next) };
  watchers.forEach((tell) => tell());
}
const subscribe = (tell: () => void) => {
  watchers.add(tell);
  return () => void watchers.delete(tell);
};

export const useDesk = () => useSyncExternalStore(subscribe, () => desk, () => CLOSED);
export const act = (action: Action) => setDesk({ calc: press(desk.calc, action) });
/** A key on the curve being typed. Degrees or radians hold for both. */
export const actOnCurve = (action: Action) =>
  setDesk(({ graph }) => ({
    graph: { ...graph, lines: graph.lines.map((line, i) => (action.do === "mode" || i === graph.on ? press(line, action) : line)) as [Calculator, Calculator] },
  }));

export function closeCalculator(): void {
  giveUpSide?.();
  giveUpSide = null;
  if (desk.open) setDesk({ open: false, full: false });
}
export function openCalculator({ note = null, exam = false }: { note?: string | null; exam?: boolean } = {}): void {
  giveUpSide = takeTheSide(closeCalculator);
  setDesk({ open: true, note, exam, mode: openIn(desk.mode, exam) });
}
