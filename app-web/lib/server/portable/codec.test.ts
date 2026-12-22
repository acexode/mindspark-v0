// @vitest-environment node
import { gunzipSync, gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { CURRENT_EXPORT_VERSION, MAX_PAYLOAD_BYTES } from "@/lib/domain/portable/format";
import { v1Payload } from "@/tests/helpers/portable-fixture";
import { decodeExport, encodeExport } from "./codec";

const NOW = new Date("2026-12-20T08:00:00.000Z");
/** Cheap scrypt for tests only; real files use PASSPHRASE_PARAMS. */
const CHEAP = { N: 1024, r: 8, p: 1 };
const encode = (password?: string) => encodeExport(v1Payload(), { appVersion: "0.3.0", now: NOW, password, passphraseParams: CHEAP });

const rewrap = (bytes: Buffer, change: (envelope: Record<string, unknown>) => unknown) =>
  gzipSync(Buffer.from(JSON.stringify(change(JSON.parse(gunzipSync(bytes).toString("utf-8")))), "utf-8"));

describe(".mindspark files", () => {
  it("round-trips without a password, with the manifest readable", async () => {
    const bytes = await encode();
    const decoded = await decodeExport(bytes);
    expect(decoded.ok && decoded.payload).toEqual(v1Payload());
    expect(decoded.ok && decoded.manifest).toMatchObject({ format: "mindspark-export", formatVersion: CURRENT_EXPORT_VERSION, appVersion: "0.3.0", encrypted: false });
  });

  it("still opens a version 1 file", async () => {
    const old = rewrap(await encode(), (e) => ({ ...e, manifest: { ...(e.manifest as object), formatVersion: 1 } }));
    const decoded = await decodeExport(old);
    expect(decoded.ok && decoded.payload).toEqual(v1Payload());
  });

  it("round-trips with a password, and says when one is missing or wrong", async () => {
    const bytes = await encode("blue kettle");
    expect(gunzipSync(bytes).toString("utf-8")).not.toContain("Amina");
    expect(await decodeExport(bytes)).toEqual({ ok: false, problem: "password-needed" });
    expect(await decodeExport(bytes, "blue kettles")).toEqual({ ok: false, problem: "wrong-password" });
    const opened = await decodeExport(bytes, "blue kettle");
    expect(opened.ok && opened.payload.profile.preferredName).toBe("Amina");
  });

  it("refuses a locked payload moved under another manifest", async () => {
    const bytes = await encode("blue kettle");
    const moved = rewrap(bytes, (e) => ({ ...e, manifest: { ...(e.manifest as object), createdAt: "2027-01-01T00:00:00.000Z" } }));
    expect(await decodeExport(moved, "blue kettle")).toEqual({ ok: false, problem: "wrong-password" });
  });

  it("calls a changed payload damaged (checksum)", async () => {
    const forged = rewrap(await encode(), (e) => ({ ...e, payload: String(e.payload).replace('"xp":120', '"xp":99999') }));
    expect(await decodeExport(forged)).toEqual({ ok: false, problem: "corrupt" });
  });

  it("tells other files, damaged files and newer files apart", async () => {
    expect(await decodeExport(new TextEncoder().encode("%PDF-1.7 not a progress file"))).toEqual({ ok: false, problem: "not-mindspark" });
    expect(await decodeExport(gzipSync(Buffer.from('{"hello":"world"}')))).toEqual({ ok: false, problem: "not-mindspark" });
    const good = await encode();
    expect(await decodeExport(good.subarray(0, good.length - 20))).toEqual({ ok: false, problem: "corrupt" });
    const newer = rewrap(good, (e) => ({ ...e, manifest: { ...(e.manifest as object), formatVersion: CURRENT_EXPORT_VERSION + 1 } }));
    expect(await decodeExport(newer)).toEqual({ ok: false, problem: "newer" });
  });

  it("refuses a file that unzips to more than the limit", async () => {
    const bomb = gzipSync(Buffer.alloc(MAX_PAYLOAD_BYTES + 1024, 0x20));
    expect(bomb.length).toBeLessThan(1_000_000);
    expect(await decodeExport(bomb)).toEqual({ ok: false, problem: "too-big" });
  });

  it("refuses a payload that passes the checksum but not the schema", async () => {
    const bad = v1Payload();
    (bad.profile as { xp: number }).xp = -1;
    const bytes = await encodeExport(bad, { appVersion: "0.3.0", now: NOW });
    expect(await decodeExport(bytes)).toEqual({ ok: false, problem: "invalid" });
  });
});
