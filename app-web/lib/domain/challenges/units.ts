/**
 * Units a challenge answer can be given in. Each belongs to a family (length, money, energy…) and has a factor to
 * the family's base unit, so 250 cm and 2.5 m compare as equal and "₦225 thousand" is ₦225,000. Pure.
 *
 * Money counts in naira with "thousand" and "million" units because that is how prices are said in a Nigerian
 * market and how students slip: ₦225 written where ₦225,000 is meant. Bytes are decimal (1 MB = 1,000,000 bytes),
 * as storage is sold; a challenge that needs binary units should say so in its data.
 */
export const UNIT_FAMILIES = ["length", "area", "volume", "money", "power", "energy", "voltage", "current", "charge", "time", "mass", "force", "moment", "line-load", "pressure", "modulus", "data", "percent", "count"] as const;
export type UnitFamily = (typeof UNIT_FAMILIES)[number];

interface UnitDef {
  family: UnitFamily;
  /** Multiply by this to get the family's base unit. */
  factor: number;
  /** As written after a number ("m²", "₦ thousand"). Empty for a plain count. */
  label: string;
  /** Money is written before the number: ₦283,824. */
  prefix?: boolean;
}

export const UNITS = {
  mm: { family: "length", factor: 0.001, label: "mm" },
  cm: { family: "length", factor: 0.01, label: "cm" },
  m: { family: "length", factor: 1, label: "m" },
  km: { family: "length", factor: 1000, label: "km" },
  mm2: { family: "area", factor: 1e-6, label: "mm²" },
  cm2: { family: "area", factor: 1e-4, label: "cm²" },
  m2: { family: "area", factor: 1, label: "m²" },
  mm3: { family: "volume", factor: 1e-9, label: "mm³" },
  cm3: { family: "volume", factor: 1e-6, label: "cm³" },
  L: { family: "volume", factor: 1e-3, label: "litres" },
  m3: { family: "volume", factor: 1, label: "m³" },
  NGN: { family: "money", factor: 1, label: "₦", prefix: true },
  kNGN: { family: "money", factor: 1e3, label: "₦ thousand", prefix: true },
  mNGN: { family: "money", factor: 1e6, label: "₦ million", prefix: true },
  W: { family: "power", factor: 1, label: "W" },
  kW: { family: "power", factor: 1e3, label: "kW" },
  Wh: { family: "energy", factor: 1, label: "Wh" },
  kWh: { family: "energy", factor: 1e3, label: "kWh" },
  V: { family: "voltage", factor: 1, label: "V" },
  mA: { family: "current", factor: 1e-3, label: "mA" },
  A: { family: "current", factor: 1, label: "A" },
  mAh: { family: "charge", factor: 1e-3, label: "mAh" },
  Ah: { family: "charge", factor: 1, label: "Ah" },
  s: { family: "time", factor: 1, label: "s" },
  min: { family: "time", factor: 60, label: "min" },
  h: { family: "time", factor: 3600, label: "h" },
  day: { family: "time", factor: 86400, label: "days" },
  year: { family: "time", factor: 31_536_000, label: "years" },
  g: { family: "mass", factor: 1e-3, label: "g" },
  kg: { family: "mass", factor: 1, label: "kg" },
  t: { family: "mass", factor: 1e3, label: "tonnes" },
  N: { family: "force", factor: 1, label: "N" },
  kN: { family: "force", factor: 1e3, label: "kN" },
  Nm: { family: "moment", factor: 1, label: "N m" },
  kNm: { family: "moment", factor: 1e3, label: "kN m" },
  "N/m": { family: "line-load", factor: 1, label: "N/m" },
  "kN/m": { family: "line-load", factor: 1e3, label: "kN/m" },
  Pa: { family: "pressure", factor: 1, label: "Pa" },
  kPa: { family: "pressure", factor: 1e3, label: "kN/m²" },
  MPa: { family: "pressure", factor: 1e6, label: "N/mm²" },
  /** Section modulus (a length cubed), kept apart from volume so cm³ of steel section never meets litres. */
  "mm3-section": { family: "modulus", factor: 1e-9, label: "mm³" },
  "cm3-section": { family: "modulus", factor: 1e-6, label: "cm³" },
  B: { family: "data", factor: 1, label: "bytes" },
  KB: { family: "data", factor: 1e3, label: "KB" },
  MB: { family: "data", factor: 1e6, label: "MB" },
  GB: { family: "data", factor: 1e9, label: "GB" },
  percent: { family: "percent", factor: 1, label: "%" },
  count: { family: "count", factor: 1, label: "" },
} as const satisfies Record<string, UnitDef>;

export type UnitId = keyof typeof UNITS;
export const UNIT_IDS = Object.keys(UNITS) as UnitId[];

export function isUnitId(value: unknown): value is UnitId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(UNITS, value);
}

export function unitFamily(id: UnitId): UnitFamily {
  return UNITS[id].family;
}

/** The units of one family, smallest first: the default choices offered beside a numeric answer. */
export function familyUnits(family: UnitFamily): UnitId[] {
  return UNIT_IDS.filter((id) => UNITS[id].family === family).sort((a, b) => UNITS[a].factor - UNITS[b].factor);
}

/** `value` in unit `from`, expressed in unit `to` (same family). */
export function convert(value: number, from: UnitId, to: UnitId): number {
  return (value * UNITS[from].factor) / UNITS[to].factor;
}

/** A unit as a student reads it in a picker or a sentence. A count uses the stage's noun ("cartons"). */
export function unitLabel(id: UnitId, noun?: string): string {
  return id === "count" ? (noun ?? "") : UNITS[id].label;
}

/** How many decimal places a value needs, up to `max`, so 22.68 stays 22.68 and 283824 shows no decimals. */
function placesFor(value: number, max: number): number {
  for (let places = 0; places < max; places += 1) {
    if (Math.abs(value - Number(value.toFixed(places))) < 1e-9 * Math.max(1, Math.abs(value))) return places;
  }
  return max;
}

/** A number with thousands separators: 283824 → "283,824"; 22.68 → "22.68". */
export function formatNumber(value: number, maxPlaces = 3): string {
  const places = placesFor(value, maxPlaces);
  return value.toLocaleString("en-NG", { minimumFractionDigits: places, maximumFractionDigits: places });
}

/** A value with its unit, as written in a sentence: "₦283,824", "22.68 m²", "18 cartons", "12.5%". */
export function formatQuantity(value: number, unit: UnitId, noun?: string, maxPlaces = 3): string {
  const n = formatNumber(value, maxPlaces);
  const def: UnitDef = UNITS[unit];
  if (unit === "NGN") return `₦${n}`;
  if (def.prefix) return `₦${n} ${def.label.replace("₦ ", "")}`;
  if (unit === "percent") return `${n}%`;
  const label = unitLabel(unit, noun);
  return label ? `${n} ${label}` : n;
}

/**
 * What a student typed, as a number: commas and spaces between digit groups are allowed ("45,000", "45 000"), and a
 * leading ₦ or a trailing % is ignored. Anything else that is not a plain number is null, never a guess.
 */
export function parseNumberInput(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string") return null;
  const text = raw.trim().replace(/^₦\s*/, "").replace(/\s*%$/, "").replace(/−/g, "-");
  if (!/^-?(\d{1,3}([, ]\d{3})+|\d+)?(\.\d+)?$/.test(text) || !/\d/.test(text)) return null;
  const value = Number(text.replace(/[, ]/g, ""));
  return Number.isFinite(value) ? value : null;
}
