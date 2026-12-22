/**
 * A small layered layout, written in house (no graph library). Nodes sit in horizontal lanes (one per
 * topic, plus "builds on" and "leads to" lanes when one topic is shown). Inside a lane, columns are
 * topological layers of the lane's own edges, so a chain reads left to right; nodes in the same column are
 * ordered by where their parents sit (barycentre), then by curriculum order. Same input, same picture.
 */

export const NODE_W = 172;
export const NODE_H = 58;
export const GAP_X = 44;
export const GAP_Y = 14;
export const LANE_HEAD = 34;
export const LANE_PAD = 16;
export const LANE_GAP = 14;
/** A column holds at most this many nodes; more spill into the next column. */
export const MAX_ROWS = 3;

export interface LayoutNodeInput {
  id: string;
  lane: string;
  /** Curriculum order: the tie-break everywhere. */
  order: number;
}

export interface LayoutInput {
  lanes: { id: string; label: string }[];
  nodes: LayoutNodeInput[];
  edges: { from: string; to: string }[];
}

export interface PlacedNode {
  id: string;
  lane: string;
  layer: number;
  x: number;
  y: number;
}

export interface PlacedLane {
  id: string;
  label: string;
  y: number;
  height: number;
}

export interface PlacedEdge {
  from: string;
  to: string;
  /** SVG path data, ending at the node it points to. */
  d: string;
}

export interface Layout {
  width: number;
  height: number;
  nodes: PlacedNode[];
  lanes: PlacedLane[];
  edges: PlacedEdge[];
}

export function layout(input: LayoutInput): Layout {
  const laneOf = new Map(input.nodes.map((n) => [n.id, n.lane]));
  const orderOf = new Map(input.nodes.map((n) => [n.id, n.order]));
  const edges = input.edges.filter((e) => laneOf.has(e.from) && laneOf.has(e.to) && e.from !== e.to);
  const parents = new Map<string, string[]>();
  for (const e of edges) parents.set(e.to, [...(parents.get(e.to) ?? []), e.from]);

  const byOrder = (a: string, b: string) => (orderOf.get(a)! - orderOf.get(b)!) || a.localeCompare(b);
  const layerOf = sameLaneLayers(input.nodes, parents, laneOf, byOrder);

  const placed = new Map<string, PlacedNode>();
  const lanes: PlacedLane[] = [];
  let top = LANE_PAD;
  let width = 0;

  for (const lane of input.lanes) {
    const ids = input.nodes.filter((n) => n.lane === lane.id).map((n) => n.id).sort(byOrder);
    if (ids.length === 0) continue;
    const layers = Math.max(...ids.map((id) => layerOf.get(id)!)) + 1;
    const rowIndex = new Map<string, number>();
    let column = 0;
    let rows = 1;

    for (let layer = 0; layer < layers; layer++) {
      const cell = ids.filter((id) => layerOf.get(id) === layer).sort((a, b) => {
        const diff = barycentre(a, parents, laneOf, rowIndex) - barycentre(b, parents, laneOf, rowIndex);
        return diff || byOrder(a, b);
      });
      if (cell.length === 0) continue;
      cell.forEach((id, i) => {
        const col = column + Math.floor(i / MAX_ROWS);
        const row = i % MAX_ROWS;
        rowIndex.set(id, row);
        rows = Math.max(rows, row + 1);
        placed.set(id, {
          id,
          lane: lane.id,
          layer,
          x: LANE_PAD + col * (NODE_W + GAP_X),
          y: top + LANE_HEAD + row * (NODE_H + GAP_Y),
        });
      });
      column += Math.ceil(cell.length / MAX_ROWS);
    }

    const height = LANE_HEAD + rows * NODE_H + (rows - 1) * GAP_Y + LANE_PAD;
    lanes.push({ id: lane.id, label: lane.label, y: top, height });
    top += height + LANE_GAP;
    width = Math.max(width, LANE_PAD * 2 + column * NODE_W + (column - 1) * GAP_X);
  }

  const nodes = input.nodes.map((n) => placed.get(n.id)).filter((n): n is PlacedNode => Boolean(n));
  const sortedEdges = [...edges].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
  return {
    width,
    height: top - LANE_GAP + LANE_PAD,
    nodes,
    lanes,
    edges: sortedEdges.map((e) => ({ from: e.from, to: e.to, d: edgePath(placed.get(e.from)!, placed.get(e.to)!) })),
  };
}

/** Longest path from a source, counting only edges inside the lane. Safe on bad (cyclic) input. */
function sameLaneLayers(
  nodes: LayoutNodeInput[],
  parents: Map<string, string[]>,
  laneOf: Map<string, string>,
  byOrder: (a: string, b: string) => number,
): Map<string, number> {
  const layer = new Map<string, number>();
  const visiting = new Set<string>();
  const visit = (id: string): number => {
    const known = layer.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const sameLane = (parents.get(id) ?? []).filter((p) => laneOf.get(p) === laneOf.get(id)).sort(byOrder);
    const value = sameLane.reduce((max, p) => Math.max(max, visit(p) + 1), 0);
    visiting.delete(id);
    layer.set(id, value);
    return value;
  };
  for (const n of [...nodes].sort((a, b) => byOrder(a.id, b.id))) visit(n.id);
  return layer;
}

function barycentre(id: string, parents: Map<string, string[]>, laneOf: Map<string, string>, rowIndex: Map<string, number>): number {
  const rows = (parents.get(id) ?? []).filter((p) => laneOf.get(p) === laneOf.get(id) && rowIndex.has(p)).map((p) => rowIndex.get(p)!);
  return rows.length === 0 ? 0 : rows.reduce((a, b) => a + b, 0) / rows.length;
}

/** Inside a lane: right side to left side. Between lanes: bottom to top (or top to bottom going up). */
export function edgePath(from: PlacedNode, to: PlacedNode): string {
  if (from.lane === to.lane && to.x > from.x) {
    const x1 = from.x + NODE_W;
    const y1 = from.y + NODE_H / 2;
    const x2 = to.x;
    const y2 = to.y + NODE_H / 2;
    const dx = Math.max(16, (x2 - x1) / 2);
    return `M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`;
  }
  const down = to.y > from.y;
  const x1 = from.x + NODE_W / 2;
  const y1 = down ? from.y + NODE_H : from.y;
  const x2 = to.x + NODE_W / 2;
  const y2 = down ? to.y : to.y + NODE_H;
  const dy = Math.max(20, Math.abs(y2 - y1) / 2) * (down ? 1 : -1);
  return `M${x1} ${y1} C${x1} ${y1 + dy} ${x2} ${y2 - dy} ${x2} ${y2}`;
}
