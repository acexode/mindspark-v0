import { deflateRawSync, inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { cleanGrid } from "./grid";
import { readList } from "./read-list";
import { readWorkbook } from "./xlsx";

/** A small zip, as a spreadsheet program writes one: some parts packed, some not. */
function zip(parts: Record<string, string>): Uint8Array {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  Object.entries(parts).forEach(([name, body], i) => {
    const raw = Buffer.from(body);
    const method = i % 2 ? 8 : 0;
    const data = method ? deflateRawSync(raw) : raw;
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(method, 8);
    head.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(method, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(raw.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    local.push(head, Buffer.from(name), data);
    central.push(entry, Buffer.from(name));
    offset += 30 + name.length + data.length;
  });
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(parts).length, 10);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...local, ...central, end]));
}
const inflate = async (d: Uint8Array) => new Uint8Array(inflateRawSync(d));

const BOOK = zip({
  "xl/workbook.xml": '<workbook><sheets><sheet name="JSS1 A" sheetId="1" r:id="rId1"/><sheet name="JSS2" sheetId="2" r:id="rId2"/><sheet name="Fees" sheetId="3" state="hidden" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
  "xl/sharedStrings.xml": '<sst><si><t>Name</t></si><si><t>Adm No</t></si><si><r><t>OBI </t></r><r><rPr/><t xml:space="preserve">ADA</t></r></si><si><t>O&apos;Neill &amp; Musa</t></si></sst>',
  "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row r="1"><c r="B1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"/><row r="3"><c r="A3"><v>1</v></c><c r="B3" t="s" s="4"><v>2</v></c><c r="C3"><v>1024</v></c></row></sheetData></worksheet>',
  "xl/worksheets/sheet2.xml": '<worksheet><sheetData><row r="1"><c r="B1" t="inlineStr"><is><t>Musa Bello</t></is></c><c r="C1" s="1"/><c r="D1"><f>1+1</f><v>2</v></c></row></sheetData></worksheet>',
});

describe("a workbook", () => {
  it("gives each sheet under its own name, with gaps kept and hidden sheets left out", async () => {
    expect(await readWorkbook(BOOK, inflate)).toEqual([["JSS1 A"], ["", "Name", "Adm No"], [], ["1", "Obi ADA".replace("Obi", "OBI"), "1024"], ["JSS2"], ["", "Musa Bello", "", "2"]]);
  });
  it("reads as a list with a class for each sheet", async () => {
    const classes = [{ id: "a", levelName: "JSS1", arm: "A" }, { id: "b", levelName: "JSS2", arm: "" }];
    expect(readList(cleanGrid(await readWorkbook(BOOK, inflate)), classes).rows.map((r) => [r.name, r.classId, r.admissionNo])).toEqual([["Obi Ada", "a", "1024"], ["Musa Bello", "b", ""]]);
  });
  it("says no to anything else", async () => {
    await expect(readWorkbook(new TextEncoder().encode("Name,Class\nAda,JSS1"), inflate)).rejects.toThrow();
    await expect(readWorkbook(zip({ "word/document.xml": "<x/>" }), inflate)).rejects.toThrow();
  });
});
