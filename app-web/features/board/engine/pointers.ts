import type { Vec } from "@/lib/domain/board/types";
import { pan, toPaper, zoomAt } from "@/lib/domain/board/view";
import { makeTool } from "../tools";
import type { ToolId } from "../tools/catalogue";
import type { Press, Tool } from "../tools/tool";
import type { BoardStore } from "./board";

/**
 * Turns pointer, wheel and pinch events into work for the tool in hand. One finger draws and two move the paper; once
 * a stylus has been seen, fingers only move the paper, so a resting palm leaves no marks.
 */
export class Pointers {
  tool: Tool;
  private toolId: ToolId;
  private down = new Map<number, Vec>();
  private active: number | null = null;
  private hand: Vec | null = null;
  private stylus = false;
  /** Space held: the hand, until it is let go. */
  spaceHeld = false;

  constructor(
    private board: BoardStore,
    private element: HTMLElement,
    /** A small board inside a page lets the wheel scroll the page. */
    private wheelPans: boolean,
  ) {
    this.toolId = board.state.tool;
    this.tool = makeTool(this.toolId);
  }

  /** Called when the board changes: swaps the tool if another was picked up. */
  sync() {
    if (this.board.state.tool === this.toolId) return;
    // Swapped first: putting the old tool down may change the board, which comes straight back here.
    const old = this.tool;
    this.toolId = this.board.state.tool;
    this.tool = makeTool(this.toolId);
    old.cancel?.(this.board);
    this.board.repaint("live");
  }

  attach(): () => void {
    const el = this.element;
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
      el.addEventListener(type, fn, options);
      return () => el.removeEventListener(type, fn, options);
    };
    const off = [
      on("pointerdown", this.onDown),
      on("pointermove", this.onMove),
      on("pointerup", this.onUp),
      on("pointercancel", this.onCancel),
      on("pointerleave", (e) => e.pointerType === "mouse" && this.active === null && this.tool.hover?.(this.board, null)),
      on("wheel", this.onWheel, { passive: false }),
      on("contextmenu", (e) => e.preventDefault()),
    ];
    return () => off.forEach((f) => f());
  }

  private place(e: PointerEvent | WheelEvent): Vec {
    const r = this.element.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private press(e: PointerEvent): Press {
    const s = this.place(e);
    return { s, p: toPaper(this.board.state.view, this.board.state.size, s), pressure: e.pressure, by: e.pointerType, shift: e.shiftKey };
  }

  private onDown = (e: PointerEvent) => {
    if (e.button === 2) return;
    if (e.pointerType === "pen") this.stylus = true;
    this.element.setPointerCapture(e.pointerId);
    this.down.set(e.pointerId, this.place(e));
    if (this.down.size === 2) {
      this.tool.cancel?.(this.board);
      this.active = this.hand = null;
      return;
    }
    if (this.down.size > 2) return;
    if (e.button === 1 || this.spaceHeld || (this.stylus && e.pointerType === "touch")) {
      this.hand = this.place(e);
      return;
    }
    // Typing in a label is finished by pressing anywhere else.
    if (this.board.state.editing) return;
    this.active = e.pointerId;
    this.tool.down?.(this.board, this.press(e));
  };

  private onMove = (e: PointerEvent) => {
    const now = this.place(e);
    if (this.down.size === 2 && this.down.has(e.pointerId)) return this.pinch(e.pointerId, now);
    if (this.down.has(e.pointerId)) this.down.set(e.pointerId, now);
    if (this.hand) {
      this.board.set({ view: pan(this.board.state.view, now.x - this.hand.x, now.y - this.hand.y) });
      this.hand = now;
      return;
    }
    if (this.active === e.pointerId) {
      const all = e.getCoalescedEvents?.() ?? [];
      for (const each of all.length ? all : [e]) this.tool.move?.(this.board, this.press(each));
    } else if (this.active === null && this.down.size === 0) this.tool.hover?.(this.board, this.press(e));
  };

  private onUp = (e: PointerEvent) => {
    this.down.delete(e.pointerId);
    this.hand = null;
    if (this.active !== e.pointerId) return;
    this.active = null;
    this.tool.up?.(this.board, this.press(e));
    if (e.pointerType !== "mouse") this.tool.hover?.(this.board, null);
  };

  private onCancel = (e: PointerEvent) => {
    this.down.delete(e.pointerId);
    this.hand = null;
    if (this.active === e.pointerId) this.tool.cancel?.(this.board);
    this.active = null;
  };

  private pinch(id: number, now: Vec) {
    const other = [...this.down].find(([key]) => key !== id)?.[1];
    const was = this.down.get(id);
    if (!other || !was) return;
    const middle = (a: Vec, b: Vec) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const apart = (a: Vec, b: Vec) => Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
    const from = middle(was, other);
    const to = middle(now, other);
    const { view, size } = this.board.state;
    this.board.set({ view: zoomAt(pan(view, to.x - from.x, to.y - from.y), size, to, apart(now, other) / apart(was, other)) });
    this.down.set(id, now);
  }

  private onWheel = (e: WheelEvent) => {
    // A trackpad pinch arrives as a wheel with Ctrl held.
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      this.board.zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.011), this.place(e));
    } else if (this.wheelPans) {
      e.preventDefault();
      const line = e.deltaMode === 1 ? 16 : 1;
      this.board.set({ view: pan(this.board.state.view, -e.deltaX * line, -e.deltaY * line) });
    }
  };
}
