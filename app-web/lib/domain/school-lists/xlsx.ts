import type { Grid } from "./grid";

/**
 * Reads the words out of an .xlsx file, enough for a class list: the text and numbers of each sheet, no styles, formulas
 * or dates. The file is a zip of XML. It is read in the browser, so it never leaves the school's computer; only the names,
 * classes and admission numbers somebody has looked over are sent.
 */
export type Inflate = (data: Uint8Array) => Promise<Uint8Array>;

const MAX_PART = 30 * 1024 * 1024;
const MAX_SHEETS = 40;

interface Entry {
  method: number;
  data: Uint8Array;
}

/** The zip's own list of what is in it, read from its end. */
function entriesOf(file: Uint8Array): Map<string, Entry> {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let end = file.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error("not a zip");
  const found = new Map<string, Entry>();
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0 && view.getUint32(at, true) === 0x02014b50; n -= 1) {
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const start = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(file.subarray(at + 46, at + 46 + nameLength));
    const data = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
    found.set(name.replace(/^\//, ""), { method: view.getUint16(at + 10, true), data: file.subarray(data, data + size) });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return found;
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const text = (xml: string) => xml.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex?: string, dec?: string, name?: string) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : (NAMED[name ?? ""] ?? all)));
/** The words of a string that may be cut into differently styled pieces, without the reading marks some languages add. */
const pieces = (xml: string) => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => text(m[1]!)).join("");
const attribute = (tag: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1];

function columnOf(ref: string | undefined, fallback: number): number {
  const letters = /^[A-Z]+/.exec(ref ?? "")?.[0];
  return letters ? [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : fallback;
}

export function sheetRows(xml: string, shared: readonly string[]): Grid {
  return [...xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map((row) => {
    const cells: string[] = [];
    for (const [, tag = "", inner = ""] of (row[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const at = columnOf(attribute(tag, "r"), cells.length);
      if (at > 100) continue;
      const type = attribute(tag, "t");
      const value = text(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? "");
      while (cells.length < at) cells.push("");
      cells[at] = type === "s" ? (shared[Number(value)] ?? "") : type === "inlineStr" ? pieces(inner) : type === "e" ? "" : value;
    }
    return cells;
  });
}

/** Every sheet one after another. Each that was given a name starts with it, so a workbook with a sheet for each class says which class it is. */
export async function readWorkbook(file: Uint8Array, inflate: Inflate): Promise<Grid> {
  const entries = entriesOf(file);
  const part = async (name: string): Promise<string | null> => {
    const entry = entries.get(name);
    if (!entry) return null;
    const data = entry.method === 0 ? entry.data : entry.method === 8 ? await inflate(entry.data) : null;
    if (!data || data.length > MAX_PART) throw new Error("too big, or packed in a way we don't know");
    return new TextDecoder().decode(data);
  };
  const book = await part("xl/workbook.xml");
  if (!book) throw new Error("not a workbook");
  const links = new Map([...((await part("xl/_rels/workbook.xml.rels")) ?? "").matchAll(/<Relationship\b([^>]*)>/g)].map((m) => [attribute(m[1]!, "Id"), attribute(m[1]!, "Target")] as const));
  const shared = [...((await part("xl/sharedStrings.xml")) ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => pieces(m[1]!));
  const grid: Grid = [];
  const sheets = [...book.matchAll(/<sheet\b([^>]*?)\/?>/g)].filter((m) => !/hidden/i.test(attribute(m[1]!, "state") ?? "")).slice(0, MAX_SHEETS);
  for (const [, tag = ""] of sheets) {
    const target = links.get(attribute(tag, "r:id"))?.replace(/^\//, "");
    const xml = target ? await part(target.startsWith("xl/") ? target : `xl/${target}`) : null;
    const rows = xml ? sheetRows(xml, shared) : [];
    const name = text(attribute(tag, "name") ?? "");
    if (rows.some((r) => r.some((c) => c.trim()))) grid.push(...(/^sheet ?\d*$/i.test(name) ? [] : [[name]]), ...rows);
  }
  return grid;
}
