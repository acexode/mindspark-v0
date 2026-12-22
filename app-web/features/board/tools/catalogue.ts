import type { ConstructionTool } from "@/lib/content/construction-schema";
import type { Mode } from "../engine/board";

export type ToolId =
  | "hand" | "pick" | "pen" | "marker" | "rubber" | "line" | "arrow" | "rect" | "ellipse" | "text" | "maths"
  | "move" | "point" | "segment" | "ray" | "infinite" | "compass" | "circle" | "mid" | "perp" | "parallel" | "remove"
  | "trace";

export interface ToolInfo {
  id: ToolId;
  label: string;
  key: string;
  modes: readonly Mode[];
  /** Which construction-task tool lets this one onto the tray; none means it is always there. */
  needs?: ConstructionTool;
}

/** Every tool, with the key that picks it up. Keys repeat only between modes. */
export const TOOLS: readonly ToolInfo[] = [
  { id: "pick", label: "Select", key: "v", modes: ["draw"] },
  { id: "pen", label: "Pen", key: "p", modes: ["draw"] },
  { id: "marker", label: "Highlighter", key: "h", modes: ["draw"] },
  { id: "rubber", label: "Rubber", key: "e", modes: ["draw"] },
  { id: "line", label: "Straight line", key: "l", modes: ["draw"] },
  { id: "arrow", label: "Arrow", key: "a", modes: ["draw"] },
  { id: "rect", label: "Rectangle", key: "r", modes: ["draw"] },
  { id: "ellipse", label: "Ellipse", key: "o", modes: ["draw"] },
  { id: "text", label: "Text", key: "t", modes: ["draw"] },
  { id: "maths", label: "Maths", key: "m", modes: ["draw"] },
  { id: "move", label: "Move", key: "v", modes: ["geometry"] },
  { id: "point", label: "Point", key: "p", modes: ["geometry"] },
  { id: "segment", label: "Join two points", key: "s", modes: ["geometry"], needs: "segment" },
  { id: "ray", label: "Line from a point", key: "a", modes: ["geometry"], needs: "ray" },
  { id: "infinite", label: "Line through two points", key: "l", modes: ["geometry"], needs: "line" },
  { id: "compass", label: "Compasses", key: "c", modes: ["geometry"], needs: "compass" },
  { id: "circle", label: "Circle through a point", key: "o", modes: ["geometry"], needs: "circle" },
  { id: "mid", label: "Midpoint", key: "m", modes: ["geometry"], needs: "mid" },
  { id: "perp", label: "Perpendicular", key: "t", modes: ["geometry"], needs: "perp" },
  { id: "parallel", label: "Parallel", key: "r", modes: ["geometry"], needs: "parallel" },
  { id: "remove", label: "Rubber", key: "e", modes: ["geometry"] },
  { id: "trace", label: "Trace", key: "t", modes: ["graph"] },
  { id: "hand", label: "Move the paper", key: " ", modes: ["draw", "geometry", "graph"] },
];

export const toolInfo = (id: ToolId): ToolInfo => TOOLS.find((t) => t.id === id)!;
export const FIRST_TOOL: Record<Mode, ToolId> = { draw: "pen", geometry: "move", graph: "trace" };

export function toolForKey(key: string, mode: Mode, allowed: readonly ConstructionTool[] | null): ToolId | null {
  const found = TOOLS.find((t) => t.key === key.toLowerCase() && t.modes.includes(mode) && (!allowed || !t.needs || allowed.includes(t.needs)));
  return found?.id ?? null;
}
