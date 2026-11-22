import "server-only";
import mammoth from "mammoth";
import { extractText as extractPdfText, getDocumentProxy } from "unpdf";
import { ACCEPTED_EXTENSIONS, MAX_PASTED_CHARS, MAX_STORED_CHARS, MAX_UPLOAD_BYTES, MIN_TEXT_CHARS, prepareText } from "@/lib/domain/materials/sections";
import type { MaterialSource } from "./store";

/** A reason a document cannot be used, written for the student. */
export class ExtractError extends Error {}

export interface Extracted {
  text: string;
  source: MaterialSource;
}

function extensionOf(name: string): (typeof ACCEPTED_EXTENSIONS)[number] | null {
  const ext = name.toLowerCase().match(/\.[a-z0-9]+$/)?.[0];
  return ACCEPTED_EXTENSIONS.find((accepted) => accepted === ext) ?? null;
}

const startsWith = (bytes: Uint8Array, signature: number[]) => signature.every((value, i) => bytes[i] === value);

function checked(raw: string, source: MaterialSource): Extracted {
  const text = prepareText(raw).slice(0, MAX_STORED_CHARS);
  if (text.length < MIN_TEXT_CHARS) {
    throw new ExtractError(
      source === "pdf"
        ? "There is hardly any text in that PDF. It may be a scan or a set of images, which Mindspark cannot read yet."
        : "There is not enough text there to work with. Add a few paragraphs.",
    );
  }
  return { text, source };
}

/** Text typed or pasted in. */
export function fromPastedText(raw: string): Extracted {
  if (raw.length > MAX_PASTED_CHARS) throw new ExtractError(`That is too long to paste (over ${MAX_PASTED_CHARS.toLocaleString("en")} characters). Upload it as a file instead.`);
  return checked(raw, "paste");
}

/**
 * Reads an uploaded file. The type is decided by what the bytes are, not only by the name, so a renamed file or an
 * executable can never be treated as a document. Nothing in the file is run.
 */
export async function fromUpload(name: string, bytes: Uint8Array): Promise<Extracted> {
  if (bytes.byteLength === 0) throw new ExtractError("That file is empty.");
  if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new ExtractError(`That file is too big. The limit is ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`);
  const ext = extensionOf(name);
  if (!ext) throw new ExtractError("Upload a .pdf, .docx, .txt or .md file, or paste the text instead.");

  if (ext === ".pdf") {
    if (!startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) throw new ExtractError("That file is not a real PDF.");
    try {
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      const { text } = await extractPdfText(pdf, { mergePages: true });
      return checked(text, "pdf");
    } catch (error) {
      if (error instanceof ExtractError) throw error;
      throw new ExtractError("That PDF could not be read. It may be damaged or password protected.");
    }
  }

  if (ext === ".docx") {
    if (!startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) throw new ExtractError("That file is not a real Word document.");
    try {
      const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      return checked(value, "docx");
    } catch (error) {
      if (error instanceof ExtractError) throw error;
      throw new ExtractError("That Word document could not be read.");
    }
  }

  // .txt and .md: plain text, which must not be a disguised binary.
  const sample = bytes.subarray(0, 4096);
  if (sample.includes(0)) throw new ExtractError("That does not look like a text file.");
  return checked(new TextDecoder("utf-8").decode(bytes), ext === ".md" ? "md" : "txt");
}
