/**
 * Nigeria's outline and its two great rivers as [longitude, latitude], for the Arena's night map. The outline is
 * Natural Earth's 1:110m country shape (public domain); the rivers are simplified by hand. A picture, not a survey.
 */
export type LonLat = readonly [number, number];

export const OUTLINE: readonly LonLat[] = [
  [2.692, 6.259], [2.749, 7.871], [2.724, 8.507], [2.912, 9.138], [3.22, 9.444], [3.705, 10.063], [3.6, 10.332], [3.797, 10.735],
  [3.572, 11.328], [3.611, 11.66], [3.681, 12.553], [3.967, 12.956], [4.108, 13.531], [4.368, 13.747], [5.443, 13.866], [6.445, 13.493],
  [6.82, 13.115], [7.331, 13.098], [7.805, 13.344], [9.015, 12.827], [9.525, 12.851], [10.115, 13.277], [10.701, 13.247], [10.99, 13.387],
  [11.528, 13.329], [12.302, 13.037], [13.084, 13.596], [13.319, 13.556], [13.995, 12.462], [14.181, 12.484], [14.577, 12.085], [14.468, 11.905],
  [14.415, 11.572], [13.573, 10.799], [13.309, 10.16], [13.168, 9.641], [12.955, 9.418], [12.754, 8.718], [12.219, 8.306], [12.064, 7.8],
  [11.839, 7.397], [11.746, 6.981], [11.059, 6.644], [10.497, 7.055], [10.118, 7.039], [9.523, 6.453], [9.233, 6.444], [8.758, 5.48],
  [8.5, 4.772], [7.462, 4.412], [7.083, 4.465], [6.698, 4.241], [5.898, 4.262], [5.363, 4.888], [5.034, 5.612], [4.326, 6.271], [3.574, 6.258],
];

export const RIVERS: readonly (readonly LonLat[])[] = [
  [[3.62, 11.68], [4.2, 11.2], [4.55, 10.75], [4.6, 9.9], [4.8, 9.15], [5.6, 8.95], [6.2, 8.5], [6.72, 7.82], [6.72, 7.1], [6.75, 6.15], [6.5, 5.5], [6.1, 4.9], [6.05, 4.35]],
  [[13.2, 9.5], [12.46, 9.27], [11.6, 9.15], [10.7, 8.5], [9.7, 8.05], [8.53, 7.76], [7.6, 7.85], [6.76, 7.8]],
];

const WEST = 2.45;
const EAST = 14.8;
const NORTH = 14.1;
const SOUTH = 3.95;
/** Width over height, with longitude narrowed for Nigeria's latitude. */
export const MAP_ASPECT = ((EAST - WEST) * Math.cos((9 * Math.PI) / 180)) / (NORTH - SOUTH);

/** A place on the map as shares of its width and height. */
export function project(lon: number, lat: number): { x: number; y: number } {
  return { x: (lon - WEST) / (EAST - WEST), y: (NORTH - lat) / (NORTH - SOUTH) };
}

/** Whether a point is inside the country (even–odd rule). */
export function inside(lon: number, lat: number): boolean {
  let hit = false;
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [xi, yi] = OUTLINE[i]!;
    const [xj, yj] = OUTLINE[j]!;
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
