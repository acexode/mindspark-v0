/**
 * Finds the class somebody meant. Lists say "SS 2 gold", "S.S.2 (Gold)", "SSS2G" and "Senior Secondary II - Gold" for one
 * class, so letters are compared with doubled ones made single and long names cut to their first letters. The classes come
 * from the school, so nothing here knows any country's names.
 */
export interface NamedClass {
  id: string;
  /** The country's name for the level, e.g. "SS2". */
  levelName: string;
  arm: string;
}

const ROMAN: Record<string, string> = { I: "1", II: "2", III: "3", IV: "4", V: "5", VI: "6" };
const squash = (letters: string) => letters.replace(/(.)\1+/g, "$1");
const flat = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/[^A-Z0-9]+/g, "");

interface Read {
  /** Ways the level may be written, each letters then number. */
  levels: string[];
  arm: string;
}

function read(raw: string): Read | null {
  const text = raw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/(?<=\b[A-Z])\.(?=[A-Z0-9])/g, "")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .replace(/^CLASS (?=.*(\d| I))/, "");
  const words = text.split(" ").map((w) => ROMAN[w] ?? w);
  // "SSII" run together.
  if (!words.some((w) => /\d/.test(w)) && words[0]) words[0] = words[0].replace(/(?<=[A-Z]S)(I{1,3})$/, (r) => ROMAN[r]!);
  const joined = words.join(" ");
  const found = /^([A-Z ]*?) ?(\d{1,2})(?:ST|ND|RD|TH)?(?= |[A-Z]|$) ?(.*)$/.exec(joined);
  if (!found) return null;
  const [, letters = "", number = "", rest = ""] = found;
  const parts = letters.split(" ").filter(Boolean);
  const ways = new Set([squash(parts.join(""))]);
  if (parts.length > 1) ways.add(squash(parts.map((p) => p[0]).join("")));
  return { levels: [...ways].map((w) => w + Number(number)), arm: rest.replace(/ /g, "") };
}

export type ClassMatch = { ok: true; id: string } | { ok: false; reason: "empty" | "unknown" | "which-arm"; /** Classes of the right level, to offer first. */ near: string[] };

export function matchClass(raw: string, classes: readonly NamedClass[]): ClassMatch {
  const wanted = flat(raw);
  if (!wanted) return { ok: false, reason: "empty", near: [] };
  const exact = classes.filter((c) => flat(`${c.levelName}${c.arm}`) === wanted);
  if (exact.length === 1) return { ok: true, id: exact[0]!.id };

  const said = read(raw);
  const level = said ? classes.filter((c) => read(c.levelName)?.levels.some((l) => said.levels.includes(l))) : [];
  if (!said || level.length === 0) {
    // "Gold" alone means one class when only one has that arm.
    const byArm = classes.filter((c) => c.arm && flat(c.arm) === wanted);
    return byArm.length === 1 ? { ok: true, id: byArm[0]!.id } : { ok: false, reason: "unknown", near: byArm.map((c) => c.id) };
  }
  const near = level.map((c) => c.id);
  if (!said.arm) {
    const plain = level.find((c) => !c.arm) ?? (level.length === 1 ? level[0] : undefined);
    return plain ? { ok: true, id: plain.id } : { ok: false, reason: "which-arm", near };
  }
  const same = level.filter((c) => flat(c.arm) === said.arm);
  if (same.length === 1) return { ok: true, id: same[0]!.id };
  const starts = level.filter((c) => c.arm && (flat(c.arm).startsWith(said.arm) || said.arm.startsWith(flat(c.arm))));
  return starts.length === 1 ? { ok: true, id: starts[0]!.id } : { ok: false, reason: "unknown", near };
}
