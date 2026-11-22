import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { fromUpload } = await import("./extract");

const SENTENCES = [
  "The cell membrane is a thin barrier made of a phospholipid bilayer.",
  "It controls which substances enter and leave the cell.",
  "Mitochondria release energy from glucose through aerobic respiration.",
  "Ribosomes build proteins by joining amino acids in the order the genes specify.",
];

/** A minimal one-page PDF with real, selectable text. */
function pdfBytes(lines: string[]): Uint8Array {
  const content = `BT /F1 11 Tf 40 740 Td 16 TL ${lines.map((l) => `(${l.replace(/[()\\]/g, "")}) Tj T*`).join(" ")} ET`;
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${content.length}>>\nstream\n${content}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, i) => {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  body += `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(body);
}

/** A minimal .docx: a zip holding the three parts Word needs. */
async function docxBytes(paragraphs: string[]): Promise<Uint8Array> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file("_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`);
  return zip.generateAsync({ type: "uint8array" });
}

describe("reading real documents", () => {
  it("extracts the text of a PDF", async () => {
    const result = await fromUpload("lecture.pdf", pdfBytes(SENTENCES));
    expect(result.source).toBe("pdf");
    expect(result.text).toContain("phospholipid bilayer");
    expect(result.text).toContain("aerobic respiration");
  });

  it("extracts the text of a Word document, one paragraph per line", async () => {
    const result = await fromUpload("notes.docx", await docxBytes(SENTENCES));
    expect(result.source).toBe("docx");
    expect(result.text).toContain("Mitochondria release energy");
    expect(result.text.split("\n").length).toBeGreaterThanOrEqual(SENTENCES.length);
  });

  it("explains itself when a PDF has no text to read", async () => {
    await expect(fromUpload("scan.pdf", pdfBytes([]))).rejects.toThrow(/hardly any text/i);
  });

  it("refuses a corrupt PDF without throwing something unfriendly", async () => {
    const broken = new TextEncoder().encode("%PDF-1.4\nthis is not really a pdf at all, just text after the header");
    await expect(fromUpload("broken.pdf", broken)).rejects.toThrow(/PDF/);
  });
});
