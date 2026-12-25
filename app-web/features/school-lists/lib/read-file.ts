import { cleanGrid, parseGrid, type Grid } from "@/lib/domain/school-lists/grid";
import { readWorkbook } from "@/lib/domain/school-lists/xlsx";

const MAX_FILE = 5 * 1024 * 1024;
const SAVE_AS_CSV = "We couldn't read that file. In your spreadsheet, choose File, then Save as, then CSV, and add that one instead. Or copy the cells and paste them here.";

const inflate = async (data: Uint8Array): Promise<Uint8Array> => {
  const packed = new Response(new Uint8Array(data)).body!.pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(packed).arrayBuffer());
};

/** Old spreadsheet programs save CSV in the computer's own letters, not UTF-8. */
function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** A class list out of a file, read on this computer: the file itself is never sent anywhere. */
export async function readListFile(file: File): Promise<{ ok: true; grid: Grid } | { ok: false; message: string }> {
  if (file.size > MAX_FILE) return { ok: false, message: "That file is very big for a class list. Copy just the names and paste them here." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const oldExcel = bytes[0] === 0xd0 && bytes[1] === 0xcf;
  try {
    if (zipped) return { ok: true, grid: cleanGrid(await readWorkbook(bytes, inflate)) };
    if (oldExcel || bytes.subarray(0, 4000).includes(0) && !(bytes[0] === 0xff && bytes[1] === 0xfe)) return { ok: false, message: SAVE_AS_CSV };
    return { ok: true, grid: parseGrid(decode(bytes)) };
  } catch {
    return { ok: false, message: SAVE_AS_CSV };
  }
}
