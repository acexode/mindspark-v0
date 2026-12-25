// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findSecrets, secretValues } from "./secrets";

let dir = "";
beforeEach(() => (dir = mkdtempSync(path.join(tmpdir(), "package-secrets-"))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const put = (name: string, text = "x") => {
  mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  writeFileSync(path.join(dir, name), text);
};

describe("a package", () => {
  it("is clean with ordinary files", () => {
    put("app/server.js", "process.env.OPENAI_API_KEY; const example = 'postgres://user:password@host/db'");
    put("app/node_modules/x/test/server.key");
    expect(findSecrets(dir)).toEqual([]);
  });

  it.each([".env.local", ".env", "data/secret-key", "data/auth-secret", ".dev-data/accounts.json", "copies/Mindspark 2026-12-25 02-00-00 nightly.mscopy", "db/PG_VERSION"])("is refused with %s in it", (name) => {
    put(`app/${name}`);
    expect(findSecrets(dir)).toHaveLength(1);
  });

  it.each([`"sk-proj-${"a1B2".repeat(10)}"`, `postgresql://owner:${"s3cr3tpw"}@ep-cool.neon.tech/db`])("is refused with a key inside a file, and doesn't repeat it", (inside) => {
    put("app/.next/server/chunk.js", `const a=${inside}`);
    const found = findSecrets(dir);
    expect(found).toHaveLength(1);
    expect(JSON.stringify(found)).not.toContain(inside.slice(4, 20));
  });

  it("is refused with a value from this computer's settings, across the edge of a piece too", () => {
    const [value] = secretValues('NAME=x\nTHING_API_KEY="abcdef-123456-ghijkl"\nOLLAMA_BASE_URL=http://localhost:11434');
    expect(value).toBe("abcdef-123456-ghijkl");
    put("app/big.bin", "-".repeat(4 * 1024 * 1024 - 10) + value + "-".repeat(100));
    expect(findSecrets(dir, [value!])).toHaveLength(1);
  });
});
