import type { ReadCurve } from "@/lib/domain/board/graphs/curve";
import type { CurveReading } from "@/lib/domain/board/graphs/read";
import { evaluate } from "@/lib/domain/board/geometry/evaluate";
import type { GeoObject, Radius, Shapes } from "@/lib/domain/board/geometry/types";
import type { BoardDoc, Highlight, Ink, Vec } from "@/lib/domain/board/types";
import { fitAbove, HOME, zoomAt, type Box, type Size, type View } from "@/lib/domain/board/view";
import type { ToolId } from "../tools/catalogue";

export type Mode = "draw" | "geometry" | "graph";

export interface Editing {
  k: "text" | "maths";
  /** The label being changed, or none for a new one. */
  id?: string;
  at: Vec;
  text: string;
  size: number;
}

export interface BoardState {
  doc: BoardDoc;
  view: View;
  size: Size;
  mode: Mode;
  tool: ToolId;
  ink: Ink;
  marker: Highlight;
  /** 0 fine, 1 medium, 2 broad: the pen, shapes and text all follow it. */
  weight: 0 | 1 | 2;
  /** Hand-drawn items picked. */
  picked: ReadonlySet<string>;
  /** The exact object picked. */
  geoPicked: string | null;
  /** How wide the compasses are open. */
  opening: Radius;
  readings: Record<string, CurveReading>;
  editing: Editing | null;
  canUndo: boolean;
  canRedo: boolean;
  /** A revealed step, drawn faintly. */
  ghost: readonly GeoObject[];
  /** Points moved for show while a check is acted out; the drawing itself is untouched. */
  acting: readonly GeoObject[] | null;
  glow: ReadonlySet<string>;
  /** Spoken to a screen reader; changes with each thing done. */
  said: string;
}

const HISTORY = 120;
/** What lies over the sheet, in pixels: the hint at its head, and the tray at its foot (taller on a narrow screen). */
export const covered = (size: Size) => ({ head: size.w < 760 ? 72 : 30, foot: size.w < 760 ? 132 : 84 });
const NONE: ReadonlySet<string> = new Set();

/** px widths on the screen when drawn; kept in paper units, so they grow and shrink with the paper afterwards. */
export const PEN_PX = [2.4, 3.8, 6.6] as const;
export const MARKER_PX = [14, 20, 32] as const;
export const SHAPE_PX = [1.8, 2.8, 5] as const;
export const TEXT_PX = [22, 30, 44] as const;

/**
 * One open board: what is on it, the window onto it, and what the student has in hand. Pointer tools change it many
 * times a second without React; React listens for the parts it shows.
 */
export class BoardStore {
  state: BoardState;
  /** Set by the surface: ask for a repaint on the next frame. */
  repaint: (layer: "scene" | "live") => void = () => {};
  private undoStack: BoardDoc[] = [];
  private redoStack: BoardDoc[] = [];
  private listeners = new Set<() => void>();
  private shapesFor: { geo: readonly GeoObject[]; shapes: Shapes } | null = null;
  /** The view the board opened with, until the student moves the paper or draws. */
  private opened: View | null = null;

  constructor(doc: BoardDoc, options: { mode?: Mode; tool?: ToolId; readings?: Record<string, CurveReading> } = {}) {
    this.state = {
      doc,
      view: HOME,
      size: { w: 0, h: 0 },
      mode: options.mode ?? "draw",
      tool: options.tool ?? "pen",
      ink: "ink",
      marker: "sun",
      weight: 1,
      picked: NONE,
      geoPicked: null,
      opening: { len: 4 },
      readings: options.readings ?? {},
      editing: null,
      canUndo: false,
      canRedo: false,
      ghost: [],
      acting: null,
      glow: NONE,
      said: "",
    };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  snapshot = () => this.state;

  set(change: Partial<BoardState>) {
    this.state = { ...this.state, ...change };
    this.repaint("scene");
    this.listeners.forEach((l) => l());
  }

  /** The drawing being dragged about: shown, but not a step to undo until `commit`. */
  preview(doc: BoardDoc) {
    this.set({ doc });
  }

  /** One finished change. `before` is the drawing to come back to, when previews have already moved on. */
  commit(doc: BoardDoc, said = "", before: BoardDoc = this.state.doc) {
    this.undoStack = [...this.undoStack.slice(-HISTORY), before];
    this.redoStack = [];
    this.set({ doc, said, canUndo: true, canRedo: false, glow: NONE });
  }

  undo() {
    const previous = this.undoStack.pop();
    if (!previous) return;
    this.redoStack.push(this.state.doc);
    this.set({ doc: previous, picked: NONE, geoPicked: null, glow: NONE, canUndo: this.undoStack.length > 0, canRedo: true, said: "Undone." });
  }

  redo() {
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push(this.state.doc);
    this.set({ doc: next, picked: NONE, geoPicked: null, glow: NONE, canUndo: true, canRedo: this.redoStack.length > 0, said: "Done again." });
  }

  /** The exact objects as shown now: acted out during a check, otherwise as drawn. */
  get geo(): readonly GeoObject[] {
    return this.state.acting ?? this.state.doc.geo;
  }

  get shapes(): Shapes {
    if (this.shapesFor?.geo !== this.geo) this.shapesFor = { geo: this.geo, shapes: evaluate(this.geo) };
    return this.shapesFor!.shapes;
  }

  get curves(): Record<string, ReadCurve> {
    return Object.fromEntries(Object.entries(this.state.readings).flatMap(([latex, r]) => (r.ok ? [[latex, r.curve] as const] : [])));
  }

  resize(size: Size, home: Box | null) {
    if (size.w <= 0) return this.set({ size });
    const untouched = this.state.size.w === 0 || (this.state.view === this.opened && !this.state.canUndo);
    if (untouched) {
      this.opened = fitAbove(home, size, covered(size), size.w < 760 ? 20 : 40);
      return this.set({ size, view: this.opened });
    }
    // A panel opening beside the sheet covers its far edge; the drawing itself does not move.
    const { size: was, view } = this.state;
    const moved = was.w > 0 ? { ...view, cx: view.cx + (size.w - was.w) / 2 / view.scale, cy: view.cy - (size.h - was.h) / 2 / view.scale } : view;
    this.set({ size, view: moved });
  }

  zoom(factor: number, at: Vec = { x: this.state.size.w / 2, y: this.state.size.h / 2 }) {
    this.set({ view: zoomAt(this.state.view, this.state.size, at, factor) });
  }

  pick(tool: ToolId) {
    this.set({ tool, picked: NONE, geoPicked: null, editing: null });
  }

  /** Paper units for a distance in screen pixels. */
  px(n: number) {
    return n / this.state.view.scale;
  }
}

let counter = 0;
export function newItemId(): string {
  counter += 1;
  return `${Date.now().toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}
