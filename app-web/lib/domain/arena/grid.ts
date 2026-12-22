import type { ArenaMode, CityLight } from "./types";

/**
 * The student's map of Nigeria at night. Each topic of a subject is one city; winning battles there lights it, and
 * the light stays. It is a picture of matches played, not of mastery, so it never goes down and never gates anything.
 */
export interface City {
  id: string;
  name: string;
  /** What the battle scene is drawn around. */
  landmark: string;
  lon: number;
  lat: number;
}

/** The power line's route, south-west to north-east. Neighbours in this list are joined on the map. */
export const CITIES: readonly City[] = [
  { id: "lagos", name: "Lagos", landmark: "Lekki–Ikoyi Link Bridge", lon: 3.39, lat: 6.46 },
  { id: "abeokuta", name: "Abeokuta", landmark: "Olumo Rock", lon: 3.35, lat: 7.15 },
  { id: "ibadan", name: "Ibadan", landmark: "Cocoa House", lon: 3.9, lat: 7.38 },
  { id: "ilorin", name: "Ilorin", landmark: "Ilorin Central Mosque", lon: 4.55, lat: 8.5 },
  { id: "akure", name: "Akure", landmark: "Idanre Hills", lon: 5.2, lat: 7.25 },
  { id: "benin-city", name: "Benin City", landmark: "The city's palace walls", lon: 5.62, lat: 6.34 },
  { id: "onitsha", name: "Onitsha", landmark: "The Niger Bridge", lon: 6.79, lat: 6.15 },
  { id: "enugu", name: "Enugu", landmark: "The Udi Hills", lon: 7.5, lat: 6.45 },
  { id: "port-harcourt", name: "Port Harcourt", landmark: "The port", lon: 7.01, lat: 4.82 },
  { id: "calabar", name: "Calabar", landmark: "The Marina", lon: 8.33, lat: 4.96 },
  { id: "makurdi", name: "Makurdi", landmark: "The Benue bridge", lon: 8.53, lat: 7.73 },
  { id: "lokoja", name: "Lokoja", landmark: "Where the Niger meets the Benue", lon: 6.74, lat: 7.8 },
  { id: "abuja", name: "Abuja", landmark: "Zuma Rock", lon: 7.49, lat: 9.06 },
  { id: "jos", name: "Jos", landmark: "The plateau rocks", lon: 8.89, lat: 9.9 },
  { id: "kaduna", name: "Kaduna", landmark: "The river bridge", lon: 7.44, lat: 10.52 },
  { id: "sokoto", name: "Sokoto", landmark: "The city's minarets", lon: 5.24, lat: 13.06 },
  { id: "kano", name: "Kano", landmark: "The old city gate", lon: 8.52, lat: 12.0 },
  { id: "bauchi", name: "Bauchi", landmark: "The savanna hills", lon: 9.84, lat: 10.31 },
  { id: "maiduguri", name: "Maiduguri", landmark: "The northern plain", lon: 13.16, lat: 11.85 },
  { id: "yola", name: "Yola", landmark: "The upper Benue", lon: 12.48, lat: 9.2 },
];

export const FULL_LIGHT = 100;

/** The city for a subject's nth topic of `count`: spread along the whole route, so a short course still crosses the country. */
export function cityFor(index: number, count: number): City {
  const n = Math.max(1, count);
  const at = n >= CITIES.length ? index : Math.floor((index * CITIES.length) / n);
  return CITIES[((at % CITIES.length) + CITIES.length) % CITIES.length]!;
}

/** The city with no topic behind it, for a weekly set: the same one for everybody that week. */
export function cityForWeek(weekId: string): City {
  return CITIES[Number(weekId.slice(-2)) % CITIES.length]!;
}

const PER_RIGHT: Record<"duel" | "best", number> = { duel: 4, best: 3 };
const WIN_LIGHT = 30;

/** Light added to a city by one match: something for every right answer, and a good deal more for winning. Two strong wins restore a city. */
export function cityGain(mode: ArenaMode, right: number, won: boolean): number {
  if (mode !== "duel" && mode !== "best") return 0;
  return right * PER_RIGHT[mode] + (won ? WIN_LIGHT : 0);
}

export function isRestored(light: CityLight | undefined): boolean {
  return (light?.light ?? 0) >= FULL_LIGHT;
}

/** How much of a subject's map is lit, 0 to 100, over all its topics. */
export function gridPercent(grid: Record<string, CityLight>, topicIds: string[]): number {
  if (topicIds.length === 0) return 0;
  return Math.round(topicIds.reduce((n, id) => n + Math.min(FULL_LIGHT, grid[id]?.light ?? 0), 0) / topicIds.length);
}
