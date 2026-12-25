// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { copyName } from "@/lib/domain/school-server/copies";

vi.mock("server-only", () => ({}));
const { createAccountFor } = await import("@/lib/server/auth");
const { verifyPassword } = await import("@/lib/server/auth/password");
const { closeDb, getDb, sharedHandle } = await import("@/lib/server/db/client");
const { authAccounts, authUsers } = await import("@/lib/server/db/schema");
const { createDbTutorKeyRepo, createSealedTutorKeyRepo } = await import("@/lib/server/profile/tutor-key-repo");
const { derivedKey } = await import("@/lib/server/secrets/secret-key");
const { changeServerSettings, readServerSettings } = await import("../settings");
const { copiesDir, copiesIn, FOLDER, putOnDrive } = await import("./files");
const { readCopy, readCopyHeader } = await import("./format");
const { lockFrom } = await import("./lock");
const { makeCopy } = await import("./make");
const { restoreCopy } = await import("./restore");

const PASSWORD = "yams-and-plantain";
const TUTOR_KEY = "gsk_a-students-own-key-0123456789";
const keys = () => createSealedTutorKeyRepo(createDbTutorKeyRepo(getDb), () => derivedKey("tutor-keys/v1"));
const student = (id: string, name: string) => createAccountFor({ kind: "username", identifier: name, name, password: PASSWORD, profileId: id });
const canLogIn = async (name: string) => {
  const [row] = await (await getDb()).select({ hash: authAccounts.password }).from(authAccounts).innerJoin(authUsers, eq(authUsers.id, authAccounts.userId)).where(eq(authUsers.username, name));
  return row?.hash ? verifyPassword(PASSWORD, row.hash) : false;
};

let dir = "";
const saved = { ...process.env };
beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "mindspark-copies-"));
  Object.assign(process.env, { MINDSPARK_STORE: "db", MINDSPARK_DATA_DIR: dir, MINDSPARK_DB_DIR: path.join(dir, "db") });
  for (const name of ["DATABASE_URL", "MINDSPARK_SECRET_KEY", "MINDSPARK_COPIES_DIR"]) delete process.env[name];
  await student("p-ada", "ada");
  await keys().set("p-ada", TUTOR_KEY);
}, 120_000);
afterAll(async () => {
  await closeDb();
  process.env = saved;
  rmSync(dir, { recursive: true, force: true });
});

const made = async (reason: "asked" | "night" = "asked", now?: Date) => {
  const copy = await makeCopy(reason, { now });
  if (!copy.ok) throw new Error(copy.message);
  return copy;
};

describe("a safety copy", () => {
  it("is made while the database is being written to, and brings back the moment it was made", async () => {
    // Twenty accounts being made at once, with a copy asked for in the middle of them.
    const busy = Promise.all(Array.from({ length: 6 }, (_, i) => student(`p-${i}`, `pupil${i}`)));
    const copy = await made();
    await busy;
    await student("p-late", "latecomer");
    expect(await canLogIn("latecomer")).toBe(true);
    await closeDb();

    const back = await restoreCopy(copy.file);
    expect(back.accounts).toBeGreaterThanOrEqual(1);
    expect(await canLogIn("ada")).toBe(true);
    expect(await canLogIn("latecomer")).toBe(false);
    expect(await keys().get("p-ada")).toBe(TUTOR_KEY);
    // What was there is kept, whole.
    expect(readdirSync(back.aside!).sort()).toEqual(["db", "secret-key"]);
  }, 120_000);

  it("carries the secret that opens saved tutor keys to a computer that has a different one", async () => {
    const copy = await made();
    await closeDb();
    writeFileSync(path.join(dir, "secret-key"), "another-computers-secret-0123456789-abcdef\n");
    await restoreCopy(copy.file, { now: new Date(Date.now() + 5_000) });
    expect(await keys().get("p-ada")).toBe(TUTOR_KEY);
  }, 120_000);

  it("with a password opens with that password only, and shows nothing without it", async () => {
    changeServerSettings({ lock: await lockFrom("the safe in the office") });
    const copy = await made("asked", new Date(Date.now() + 60_000));
    changeServerSettings({ lock: null });
    expect((await readCopyHeader(copy.file)).header.lock).not.toBeNull();
    expect(readFileSync(copy.file).includes("latecomer")).toBe(false);
    expect(readFileSync(path.join(dir, "server-settings.json"), "utf-8")).not.toContain("the safe");
    await expect(readCopy(copy.file)).rejects.toMatchObject({ kind: "password" });
    await expect(readCopy(copy.file, "the shelf")).rejects.toMatchObject({ kind: "password" });
    expect((await readCopy(copy.file, "the safe in the office")).files.map((f) => f.name)).toEqual(["secret-key", "database.tar"]);
  }, 60_000);

  it("that was cut short or changed is refused, and nothing here is touched", async () => {
    const copy = await made("asked", new Date(Date.now() + 120_000));
    const bytes = readFileSync(copy.file);
    const bad = path.join(dir, "bad.mscopy");
    writeFileSync(bad, bytes.subarray(0, bytes.length - 100));
    await expect(restoreCopy(bad)).rejects.toMatchObject({ kind: "damaged" });
    const flipped = Buffer.from(bytes);
    flipped[Math.floor(bytes.length / 2)]! ^= 1;
    writeFileSync(bad, flipped);
    await expect(restoreCopy(bad)).rejects.toMatchObject({ kind: "damaged" });
    writeFileSync(bad, "A letter to parents\nabout fees");
    await expect(restoreCopy(bad)).rejects.toMatchObject({ kind: "not-a-copy" });
    expect(await canLogIn("ada")).toBe(true);
  }, 60_000);

  it("replaces the ones that have had their time, and leaves other people's files alone", async () => {
    const old = (days: number) => path.join(copiesDir(), copyName(new Date(Date.now() - days * 24 * 60 * 60_000), "night"));
    for (const days of [15, 16, 40]) writeFileSync(old(days), "x");
    writeFileSync(path.join(copiesDir(), "Timetable.docx"), "x");
    await made("night", new Date(Date.now() + 180_000));
    expect([15, 16, 40].map((d) => existsSync(old(d)))).toEqual([false, false, false]);
    expect(existsSync(path.join(copiesDir(), "Timetable.docx"))).toBe(true);
  }, 60_000);

  it("goes on another drive as well, the same to the last byte", async () => {
    const stick = path.join(dir, "stick");
    mkdirSync(stick);
    const [newest] = await copiesIn(copiesDir());
    expect(await putOnDrive(path.join(copiesDir(), newest!.name), stick, Date.now())).toEqual({ ok: true });
    expect(readFileSync(path.join(stick, FOLDER, newest!.name)).equals(readFileSync(path.join(copiesDir(), newest!.name)))).toBe(true);
    expect(await putOnDrive(path.join(copiesDir(), newest!.name), path.join(dir, "not-there"), Date.now())).toMatchObject({ ok: false });
  });

  it("says so when it could not be made", async () => {
    const handle = { ...(await sharedHandle()), dump: () => Promise.reject(new Error("disk")) };
    expect(await makeCopy("asked", { handle })).toMatchObject({ ok: false });
    expect(readServerSettings().copyProblem).toContain("could not be made");
    await made("asked", new Date(Date.now() + 240_000));
    expect(readServerSettings().copyProblem).toBeNull();
  }, 60_000);
});
