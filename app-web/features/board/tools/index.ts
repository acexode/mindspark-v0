import type { ToolId } from "./catalogue";
import { compassTool } from "./compass";
import { moveTool, pairTool, pointTool, removeTool, throughTool } from "./geometry";
import { labelTool } from "./label";
import { panTool } from "./pan";
import { traceTool } from "./trace";
import { rubberTool, strokeTool } from "./pen";
import { selectTool } from "./select";
import { shapeTool } from "./shape";
import type { Tool } from "./tool";

/** A fresh tool each time one is picked up: nothing half-done is carried over. */
export function makeTool(id: ToolId): Tool {
  switch (id) {
    case "pen":
    case "marker":
      return strokeTool(id);
    case "rubber":
      return rubberTool();
    case "line":
    case "arrow":
    case "rect":
    case "ellipse":
      return shapeTool(id);
    case "text":
    case "maths":
      return labelTool(id);
    case "pick":
      return selectTool();
    case "hand":
      return panTool();
    case "trace":
      return traceTool();
    case "move":
      return moveTool();
    case "point":
      return pointTool();
    case "segment":
    case "ray":
    case "infinite":
    case "circle":
    case "mid":
      return pairTool(id);
    case "compass":
      return compassTool();
    case "perp":
    case "parallel":
      return throughTool(id);
    case "remove":
      return removeTool();
  }
}
