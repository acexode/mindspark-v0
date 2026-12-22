import { acacia, hill, lamps, palm, row } from "./buildings";
import type { Builder } from "./builder";
import { cableBridge, cocoaHouse, mosque, rock, trussBridge } from "./landmarks";
import { cityGate, marina, palaceWalls, plain, port } from "./landmarks-more";

/** How each city on the route is put together, back to front. The ids are those of lib/domain/arena/grid.ts. */
type Recipe = (b: Builder) => void;

const far = (b: Builder, size = 1.5, vary = 1.3) => row(b, b.pal.far, { size, vary, width: 0.42, share: 0.5 });
/** Buildings at both sides, leaving the middle for the landmark. */
const edges = (b: Builder, size: number, vary: number, opts: { low?: boolean; keep?: number } = {}) => {
  const keep = opts.keep ?? 0.24;
  row(b, b.pal.mid, { size, vary, width: 0.62, share: 0.66, low: opts.low, to: 0.5 - keep });
  row(b, b.pal.mid, { size, vary, width: 0.62, share: 0.66, low: opts.low, from: 0.5 + keep });
};
const palms = (b: Builder, at: number[]) => at.forEach((x, i) => palm(b.base, b.w * x, b.gy, b.u * (1.1 + (i % 3) * 0.3), b.pal.near, i % 2 ? -0.13 : 0.13));
const acacias = (b: Builder, at: number[]) => at.forEach((x, i) => acacia(b.base, b.w * x, b.gy, b.u * (0.9 + (i % 2) * 0.3), b.pal.near));

const ZUMA: Array<[number, number]> = [[-2.5, 0], [-2.35, 1.5], [-1.9, 2.8], [-1, 3.55], [0.1, 3.7], [1.1, 3.45], [1.9, 2.7], [2.4, 1.4], [2.6, 0]];

const RECIPES: Record<string, Recipe> = {
  lagos: (b) => {
    row(b, b.pal.far, { size: 1.9, vary: 1.7, width: 0.4, share: 0.55, dip: { at: 0.5, spread: 0.16, to: 0.45 } });
    edges(b, 2.3, 2, { keep: 0.27 });
    cableBridge(b);
  },
  abeokuta: (b) => {
    hill(b, 0.2, 7, 1.5, b.pal.far, 210);
    hill(b, 0.82, 8, 1.7, b.pal.far, 240);
    rock(b, b.w * 0.5, [[-2.6, 0], [-2.5, 0.9], [-1.7, 1.9], [-0.7, 2.3], [0.2, 3.1], [1.2, 2.9], [1.9, 1.7], [2.6, 0.9], [2.8, 0]], 9);
    row(b, b.pal.mid, { size: 0.7, vary: 0.4, width: 0.55, low: true });
  },
  ibadan: (b) => {
    hill(b, 0.18, 8, 1.7, b.pal.far, 270);
    hill(b, 0.85, 8, 1.4, b.pal.far, 270);
    row(b, b.pal.mid, { size: 0.95, vary: 0.7, width: 0.55, low: true });
    cocoaHouse(b);
  },
  ilorin: (b) => {
    far(b, 1, 0.8);
    edges(b, 0.9, 0.7, { low: true });
    mosque(b, [-2.6, -1.9, 1.9, 2.6]);
    acacias(b, [0.08, 0.92]);
  },
  akure: (b) => {
    hill(b, 0.12, 6, 1.7, b.pal.far, 120);
    rock(b, b.w * 0.36, [[-2, 0], [-1.8, 1.7], [-0.9, 3], [0.2, 3.1], [1.3, 1.8], [1.9, 0]], 7);
    rock(b, b.w * 0.6, [[-1.7, 0], [-1.6, 1.4], [-0.8, 2.5], [0.3, 2.4], [1.5, 1.2], [2, 0]], 7);
    row(b, b.pal.mid, { size: 0.75, vary: 0.5, width: 0.55, low: true });
    palms(b, [0.06, 0.93]);
  },
  "benin-city": (b) => {
    far(b, 1.3, 1);
    edges(b, 1.1, 0.8, { keep: 0.33 });
    palaceWalls(b);
    palms(b, [0.05, 0.95]);
  },
  onitsha: (b) => {
    row(b, b.pal.far, { size: 1.3, vary: 1, width: 0.4 });
    edges(b, 1.6, 1.1, { keep: 0.36 });
    trussBridge(b, 7, 1.05);
  },
  enugu: (b) => {
    hill(b, 0.25, 11, 2.6, b.pal.far, 360);
    hill(b, 0.75, 11, 3.1, b.pal.rock, 450);
    row(b, b.pal.mid, { size: 1.2, vary: 1, width: 0.55 });
  },
  "port-harcourt": (b) => {
    far(b, 1.1, 0.8);
    port(b);
    palms(b, [0.96]);
  },
  calabar: (b) => {
    hill(b, 0.6, 12, 1.5, b.pal.far, 270);
    marina(b);
  },
  makurdi: (b) => {
    far(b, 0.9, 0.6);
    edges(b, 0.9, 0.5, { low: true, keep: 0.38 });
    trussBridge(b, 5, 1.3);
    palms(b, [0.05, 0.94]);
  },
  lokoja: (b) => {
    hill(b, 0.3, 10, 3, b.pal.rock, 330);
    hill(b, 0.8, 7, 1.6, b.pal.far, 180);
    row(b, b.pal.mid, { size: 0.65, vary: 0.4, width: 0.5, low: true });
    palms(b, [0.52, 0.56, 0.95]);
  },
  abuja: (b) => {
    hill(b, 0.12, 6, 1.1, b.pal.far, 120);
    hill(b, 0.9, 6, 1.2, b.pal.far, 120);
    rock(b, b.w * 0.5, ZUMA, 16);
    row(b, b.pal.mid, { size: 1.35, vary: 1.1, width: 0.55, dip: { at: 0.5, spread: 0.32, to: 0.32 } });
  },
  jos: (b) => {
    rock(b, b.w * 0.3, [[-1.5, 0], [-1.5, 0.8], [-0.7, 1.4], [0.4, 1.3], [1.4, 0.7], [1.6, 0]], 4);
    rock(b, b.w * 0.5, [[-0.8, 0], [-0.75, 2], [-1, 2.5], [-0.4, 3.4], [0.5, 3.3], [0.9, 2.6], [0.55, 2], [0.8, 0]], 5);
    rock(b, b.w * 0.66, [[-1.1, 0], [-1, 1.4], [-0.3, 2.1], [0.6, 1.8], [1.2, 0.9], [1.4, 0]], 5);
    row(b, b.pal.mid, { size: 0.7, vary: 0.5, width: 0.55, low: true });
  },
  kaduna: (b) => {
    far(b, 1.4, 1);
    edges(b, 1.3, 1, { keep: 0.34 });
    trussBridge(b, 8, 0.75);
  },
  sokoto: (b) => {
    far(b, 0.6, 0.4);
    edges(b, 0.7, 0.4, { low: true });
    mosque(b, [-2.1, 2.1], 1.15);
    acacias(b, [0.07, 0.16, 0.9]);
  },
  kano: (b) => {
    far(b, 0.9, 0.9);
    cityGate(b);
    acacias(b, [0.05, 0.95]);
  },
  bauchi: (b) => {
    hill(b, 0.22, 8, 2.1, b.pal.far, 120);
    hill(b, 0.7, 10, 2.7, b.pal.rock, 240);
    row(b, b.pal.mid, { size: 0.7, vary: 0.4, width: 0.6, low: true });
    acacias(b, [0.42, 0.1, 0.92]);
  },
  maiduguri: (b) => {
    far(b, 0.5, 0.3);
    plain(b);
  },
  yola: (b) => {
    hill(b, 0.75, 12, 2.4, b.pal.far, 180);
    hill(b, 0.2, 7, 1.4, b.pal.far, 120);
    edges(b, 0.8, 0.4, { low: true, keep: 0.36 });
    trussBridge(b, 6, 0.8);
  },
};

export const RECIPE_IDS = Object.keys(RECIPES);

export function buildCity(b: Builder, cityId: string): void {
  (RECIPES[cityId] ?? RECIPES.lagos!)(b);
  lamps(b);
}
