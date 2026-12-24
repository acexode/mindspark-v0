import type { GeoObject } from "./geometry/types";

/**
 * A board: what was drawn by hand, exact geometry, and plotted curves, on one sheet of paper. Everything is in
 * paper units (one square, or 1 cm for geometry) with y pointing up, so a drawing means the same at any zoom.
 */
export const INKS = ["ink", "blue", "red", "green", "violet"] as const;
export type Ink = (typeof INKS)[number];
export const HIGHLIGHTS = ["sun", "leaf", "rose"] as const;
export type Highlight = (typeof HIGHLIGHTS)[number];
export const PAPERS = ["plain", "lined", "squared", "graph"] as const;
export type Paper = (typeof PAPERS)[number];

export interface Vec {
  x: number;
  y: number;
}

/** A pen or highlighter stroke: x, y and pressure (0 to 1) for each point, flat to keep a saved board small. */
export interface Stroke {
  id: string;
  k: "pen" | "marker";
  ink: Ink | Highlight;
  /** Width in paper units. */
  w: number;
  pts: number[];
}
export interface LineItem {
  id: string;
  k: "line" | "arrow";
  ink: Ink;
  w: number;
  a: Vec;
  b: Vec;
}
export interface BoxItem {
  id: string;
  k: "rect" | "ellipse";
  ink: Ink;
  w: number;
  /** Two opposite corners. */
  a: Vec;
  b: Vec;
}
export interface TextItem {
  id: string;
  k: "text" | "maths";
  ink: Ink;
  /** Top left of the first line. */
  at: Vec;
  /** Plain text, or LaTeX for maths. */
  text: string;
  /** Height of a line of text, in paper units. */
  size: number;
  /** Measured size on the paper, kept so it can be picked up without measuring again. */
  box: { w: number; h: number };
}
export type BoardItem = Stroke | LineItem | BoxItem | TextItem;

export interface Curve {
  id: string;
  /** What the student typed: "y=x^2-4", "2x+3y=6", "x=3". */
  latex: string;
  ink: Ink;
  hidden?: true;
}

export interface GraphMarks {
  /** Where curves cross the axes. */
  axes?: true;
  /** Highest and lowest points of each curve. */
  turns?: true;
  /** Where two curves meet. */
  meets?: true;
}

/** What one square stands for on each axis, and where the axes meet, as an exam's "using a scale of…". */
export interface Axes {
  x: number;
  y: number;
}

export interface BoardDoc {
  v: 1;
  paper: Paper;
  items: BoardItem[];
  geo: GeoObject[];
  curves: Curve[];
  axes: Axes;
  /** sin, cos and tan read x in degrees. */
  degrees?: true;
  marks?: GraphMarks;
  /** Inequalities rule over the part that is not wanted, as WAEC often asks. Otherwise the part that fits is tinted. */
  shade?: "unwanted";
}

export const emptyDoc = (paper: Paper = "squared"): BoardDoc => ({ v: 1, paper, items: [], geo: [], curves: [], axes: { x: 1, y: 1 } });

export const isEmptyDoc = (doc: BoardDoc) => doc.items.length === 0 && doc.curves.length === 0 && doc.geo.every((o) => o.given);

/**
 * Where a board came from, when it belongs to something: a bank question, a step-by-step problem, a construction task, or
 * a question of the student's own homework (`<session id>:<item id>`).
 */
export interface BoardLink {
  kind: "question" | "workspace" | "construction" | "homework";
  ref: string;
}

export interface Board {
  id: string;
  title: string;
  link?: BoardLink;
  doc: BoardDoc;
  createdAt: string;
  updatedAt: string;
  /** Goes up by one with every save, so two open tabs cannot silently overwrite each other. */
  rev: number;
}
