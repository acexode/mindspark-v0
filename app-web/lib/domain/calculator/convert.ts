import * as X from "./exact";
import { show } from "./format";
import { int, minus, over, plus, times } from "./operate";
import type { Value } from "./types";

/** Units of each kind. `size` is how many of the kind's first-named base one of it is, as an exact decimal. */
interface Unit {
  id: string;
  name: string;
  short: string;
  size: string;
}
export type ConverterId = "length" | "area" | "volume" | "mass" | "temperature" | "time" | "speed" | "pressure" | "energy" | "power" | "angle" | "data";
export interface Converter {
  id: ConverterId;
  name: string;
  units: Unit[];
  /** What it opens with. */
  from: string;
  to: string;
}
const u = (id: string, name: string, short: string, size: string): Unit => ({ id, name, short, size });

export const CONVERTERS: Converter[] = [
  { id: "length", name: "Length", from: "km", to: "m", units: [u("nm", "Nanometres", "nm", "0.000000001"), u("um", "Micrometres", "μm", "0.000001"), u("mm", "Millimetres", "mm", "0.001"), u("cm", "Centimetres", "cm", "0.01"), u("m", "Metres", "m", "1"), u("km", "Kilometres", "km", "1000"), u("in", "Inches", "in", "0.0254"), u("ft", "Feet", "ft", "0.3048"), u("yd", "Yards", "yd", "0.9144"), u("mi", "Miles", "mi", "1609.344"), u("nmi", "Nautical miles", "nmi", "1852")] },
  { id: "area", name: "Area", from: "m2", to: "cm2", units: [u("mm2", "Square millimetres", "mm²", "0.000001"), u("cm2", "Square centimetres", "cm²", "0.0001"), u("m2", "Square metres", "m²", "1"), u("ha", "Hectares", "ha", "10000"), u("km2", "Square kilometres", "km²", "1000000"), u("ft2", "Square feet", "ft²", "0.09290304"), u("ac", "Acres", "acres", "4046.8564224")] },
  { id: "volume", name: "Volume", from: "l", to: "cm3", units: [u("mm3", "Cubic millimetres", "mm³", "0.000000001"), u("cm3", "Cubic centimetres (ml)", "cm³", "0.000001"), u("dm3", "Cubic decimetres", "dm³", "0.001"), u("l", "Litres", "litres", "0.001"), u("m3", "Cubic metres", "m³", "1"), u("ft3", "Cubic feet", "ft³", "0.028316846592"), u("gal", "Gallons (UK)", "gallons", "0.00454609")] },
  { id: "mass", name: "Mass", from: "kg", to: "g", units: [u("ug", "Micrograms", "μg", "0.000000001"), u("mg", "Milligrams", "mg", "0.000001"), u("g", "Grams", "g", "0.001"), u("kg", "Kilograms", "kg", "1"), u("t", "Tonnes", "tonnes", "1000"), u("oz", "Ounces", "oz", "0.028349523125"), u("lb", "Pounds", "lb", "0.45359237")] },
  { id: "temperature", name: "Temperature", from: "C", to: "K", units: [u("C", "Celsius", "°C", "1"), u("K", "Kelvin", "K", "1"), u("F", "Fahrenheit", "°F", "1")] },
  { id: "time", name: "Time", from: "h", to: "min", units: [u("ms", "Milliseconds", "ms", "0.001"), u("s", "Seconds", "s", "1"), u("min", "Minutes", "min", "60"), u("h", "Hours", "h", "3600"), u("d", "Days", "days", "86400"), u("wk", "Weeks", "weeks", "604800"), u("yr", "Years (365 days)", "years", "31536000")] },
  { id: "speed", name: "Speed", from: "kmh", to: "ms", units: [u("ms", "Metres per second", "m/s", "1"), u("kmh", "Kilometres per hour", "km/h", "1/3.6"), u("mph", "Miles per hour", "mph", "0.44704"), u("kn", "Knots", "knots", "1852/3600")] },
  { id: "pressure", name: "Pressure", from: "atm", to: "Pa", units: [u("Pa", "Pascals (N/m²)", "Pa", "1"), u("kPa", "Kilopascals", "kPa", "1000"), u("MPa", "Megapascals", "MPa", "1000000"), u("bar", "Bar", "bar", "100000"), u("atm", "Atmospheres", "atm", "101325"), u("mmHg", "Millimetres of mercury", "mmHg", "101325/760")] },
  { id: "energy", name: "Energy", from: "kWh", to: "J", units: [u("J", "Joules", "J", "1"), u("kJ", "Kilojoules", "kJ", "1000"), u("MJ", "Megajoules", "MJ", "1000000"), u("cal", "Calories", "cal", "4.184"), u("kcal", "Kilocalories", "kcal", "4184"), u("kWh", "Kilowatt-hours", "kWh", "3600000"), u("eV", "Electronvolts", "eV", "0.0000000000000000001602176634")] },
  { id: "power", name: "Power", from: "kW", to: "W", units: [u("mW", "Milliwatts", "mW", "0.001"), u("W", "Watts", "W", "1"), u("kW", "Kilowatts", "kW", "1000"), u("MW", "Megawatts", "MW", "1000000"), u("hp", "Horsepower", "hp", "745.69987158227022")] },
  { id: "angle", name: "Angle", from: "deg", to: "rad", units: [u("deg", "Degrees", "°", "1"), u("rad", "Radians", "rad", "180/π"), u("arcmin", "Minutes of arc", "′", "1/60"), u("turn", "Full turns", "turns", "360")] },
  { id: "data", name: "Data", from: "GB", to: "MB", units: [u("bit", "Bits", "bits", "0.125"), u("B", "Bytes", "bytes", "1"), u("KB", "Kilobytes (1,000)", "KB", "1000"), u("MB", "Megabytes", "MB", "1000000"), u("GB", "Gigabytes", "GB", "1000000000"), u("TB", "Terabytes", "TB", "1000000000000"), u("KiB", "Kibibytes (1,024)", "KiB", "1024"), u("MiB", "Mebibytes", "MiB", "1048576"), u("GiB", "Gibibytes", "GiB", "1073741824")] },
];
export const converterOf = (id: string): Converter | undefined => CONVERTERS.find((c) => c.id === id);
export const unitOf = (c: Converter, id: string): Unit => c.units.find((x) => x.id === id) ?? c.units[0]!;

const decimal = (text: string): Value => (text === "π" ? { n: Math.PI, x: X.PI } : { n: Number(text), x: X.fromDecimal(text) });
function sizeOf(unit: Unit): Value {
  const [top, bottom] = unit.size.split("/");
  return bottom ? over(decimal(top!), decimal(bottom)) : decimal(top!);
}
const ZERO_C = decimal("273.15");
const NINE_FIFTHS = over(int(9), int(5));

function temperature(v: Value, from: string, to: string): Value {
  const c = from === "K" ? minus(v, ZERO_C) : from === "F" ? over(minus(v, int(32)), NINE_FIFTHS) : v;
  return to === "K" ? plus(c, ZERO_C) : to === "F" ? plus(times(c, NINE_FIFTHS), int(32)) : c;
}

export function convert(c: Converter, v: Value, from: string, to: string): Value {
  if (from === to) return v;
  if (c.id === "temperature") return temperature(v, from, to);
  return over(times(v, sizeOf(unitOf(c, from))), sizeOf(unitOf(c, to)));
}

const TEMPERATURE_STEPS: Record<string, string> = {
  "C>K": "Add 273.15",
  "K>C": "Take away 273.15",
  "C>F": "Multiply by 9/5, then add 32",
  "F>C": "Take away 32, then multiply by 5/9",
  "K>F": "Take away 273.15, multiply by 9/5, then add 32",
  "F>K": "Take away 32, multiply by 5/9, then add 273.15",
};
/** How it is done by hand, so the student could do the next one without us. */
export function howTo(c: Converter, from: string, to: string): string {
  if (from === to) return "The two units are the same.";
  if (c.id === "temperature") return `${TEMPERATURE_STEPS[`${from}>${to}`]}.`;
  const one = convert(c, int(1), from, to);
  const back = convert(c, int(1), to, from);
  const say = (v: Value) => {
    const s = show(v);
    return { text: `${s.text}${s.exp === null ? "" : ` × 10^${s.exp}`}`, rounded: s.rounded };
  };
  if (c.id === "angle" && [from, to].includes("rad") && [from, to].includes("deg")) return from === "deg" ? "Multiply by π, then divide by 180." : "Multiply by 180, then divide by π.";
  // The step that uses the plainer number: ÷ 1,000 and not × 0.001.
  const multiply = Math.abs(one.n) >= 1 || (say(one).rounded && !say(back).rounded ? false : back.n < 1);
  const by = say(multiply ? one : back);
  return `${multiply ? "Multiply" : "Divide"} by ${by.rounded ? "about " : ""}${by.text}.`;
}
