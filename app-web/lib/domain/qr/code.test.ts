import { describe, expect, it } from "vitest";
import { readQr } from "@/tests/helpers/qr-reader";
import { qrCode, qrPath } from "./code";
import { errorCorrection } from "./codewords";
import known from "./known-codes.json";

const LONG = `https://learn.example.ng/join/class/KHM4R7?x=${"abcdefghij".repeat(30)}`;
const inHex = (code: boolean[][]) => code.map((row) => BigInt(`0b${row.map(Number).join("")}`).toString(16)).join(" ");

describe("qrCode", () => {
  // Made with another program (the ZXing library inside MuPDF 1.28), level M: versions 1, 4, 7 and 10.
  it.each(known)("draws the same code as another program, $size modules wide", ({ text, size, rows }) => {
    const { mask } = readQr(rows.split(" ").map((h) => [...BigInt(`0x${h}`).toString(2).padStart(size, "0")].map((b) => b === "1")));
    expect(inHex(qrCode(text, mask)!)).toBe(rows);
  });

  it("knows the worked example of error correction in the standard", () => {
    // ISO/IEC 18004 Annex I: "01234567" as version 1-M.
    const data = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
    expect(errorCorrection(data, 10)).toEqual([0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55]);
  });

  it("reads back at every length it can hold, in every mask", () => {
    for (let n = 1; n <= 213; n++) expect(readQr(qrCode(LONG.slice(0, n))!).text).toBe(LONG.slice(0, n));
    for (const n of [14, 26, 42, 62, 84, 106, 122, 152, 180, 213]) {
      for (let mask = 0; mask < 8; mask++) expect(readQr(qrCode(LONG.slice(0, n), mask)!)).toMatchObject({ text: LONG.slice(0, n), mask });
    }
  });

  it("carries joining links and letters outside English", () => {
    for (const text of ["http://192.168.1.20:3000/join/class/KHM4R7", "https://learn.example.ng/join/room/ABC34", "Ọjọ́ ₦500"]) expect(readQr(qrCode(text)!).text).toBe(text);
  });

  it("refuses a text that is too long", () => {
    expect(qrCode("x".repeat(213))).toHaveLength(57);
    expect(qrCode("x".repeat(214))).toBeNull();
  });
});

describe("qrPath", () => {
  it("draws one rectangle for each run of dark modules, inside the quiet zone", () => {
    expect(qrPath([[true, true, false, true], [false, false, false, false]], 4)).toBe("M4 4h2v1h-2zM7 4h1v1h-1z");
  });
});
