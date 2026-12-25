/**
 * What a school's own server needs done outside the app, with the app stopped: one program at a time may use the school's
 * work. In the Windows package this is behind the Start menu's "Put back a safety copy" and "New password for a
 * member of staff".
 *
 *   npm run hub -- copy                      makes a safety copy now (the set-up does this before an update)
 *   npm run hub -- restore [file] [--yes]    puts a copy back; asks which when none is named
 *   npm run hub -- password                  a one-time password for a teacher or administrator who forgot theirs
 */
import { randomInt } from "node:crypto";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { newOneTimePassword } from "../lib/domain/family/one-time-password";
import { COPY_ENDING } from "../lib/domain/school-server/copies";
import { sizeWords, whenWords } from "../lib/domain/school-server/words";
import { accountsForProfiles, resetPassword } from "../lib/server/auth";
import { closeDb, inTransaction } from "../lib/server/db/client";
import { dbTarget, storeMode } from "../lib/server/db/config";
import { copiesDir, copiesIn } from "../lib/server/hub/copies/files";
import { CopyError, readCopyHeader } from "../lib/server/hub/copies/format";
import { makeCopy } from "../lib/server/hub/copies/make";
import { restoreCopy } from "../lib/server/hub/copies/restore";
import { takeFolder } from "../lib/server/hub/only-one";
import { record } from "../lib/server/schools/log";
import { forSchool, schoolsByStatus } from "../lib/server/schools/repo";

/** Something to tell the person, not a fault of the program. */
class Said extends Error {}

const [what, ...rest] = process.argv.slice(2);
const YES = rest.includes("--yes");
const ask = createInterface({ input: process.stdin, output: process.stdout });
const question = async (text: string) => (await ask.question(text)).trim();

async function choose<T>(title: string, choices: readonly T[], label: (choice: T) => string): Promise<T> {
  console.log(`\n${title}\n`);
  choices.forEach((c, i) => console.log(`  ${String(i + 1).padStart(2)}  ${label(c)}`));
  for (;;) {
    const answer = await question("\nType its number and press Enter, or just press Enter to stop: ");
    if (!answer) throw new Said("Nothing was changed.");
    const chosen = choices[Number(answer) - 1];
    if (chosen !== undefined) return chosen;
    console.log(`Type a number from 1 to ${choices.length}.`);
  }
}

async function copy(): Promise<string> {
  const made = await makeCopy("update");
  if (!made.ok) throw new Said(made.message);
  return `A safety copy was made: ${path.basename(made.file)}, ${sizeWords(made.bytes)}.`;
}

async function pickCopy(): Promise<string> {
  const dir = copiesDir();
  const copies = await copiesIn(dir);
  const now = Date.now();
  if (copies.length === 0) {
    const file = await question(`There are no safety copies in ${dir}.\nDrag a copy from another drive onto this window and press Enter: `);
    if (!file) throw new Said("Nothing was changed.");
    return file.replace(/^"|"$/g, "");
  }
  const other = "another";
  const chosen = await choose("Which safety copy?", [...copies, other] as const, (c) => (typeof c === "string" ? "One on another drive" : `Made ${whenWords(c.at, now)}, ${sizeWords(c.bytes)}`));
  if (typeof chosen !== "string") return path.join(dir, chosen.name);
  const file = await question("Drag the copy onto this window and press Enter: ");
  if (!file) throw new Said("Nothing was changed.");
  return file.replace(/^"|"$/g, "");
}

async function restore(): Promise<string> {
  const file = path.resolve(rest.find((a) => !a.startsWith("--")) ?? (await pickCopy()));
  if (!file.toLowerCase().endsWith(COPY_ENDING)) throw new Said(`A safety copy's name ends in ${COPY_ENDING}. That file is something else, so nothing was changed.`);
  const { header } = await readCopyHeader(file);
  console.log(`\n${header.school ?? "Mindspark"}, as it was ${whenWords(Date.parse(header.madeAt), Date.now())}.`);
  console.log("Everything done since then goes: answers, marks, registers and new accounts. What is here now is kept in a folder of its own, not deleted.");
  if (!YES && (await question('\nType "yes" and press Enter to put it back: ')).toLowerCase() !== "yes") throw new Said("Nothing was changed.");
  let password = process.env.MINDSPARK_COPY_PASSWORD;
  for (;;) {
    try {
      const done = await restoreCopy(file, { password });
      return `\nDone. ${done.accounts} ${done.accounts === 1 ? "account is" : "accounts are"} back, with the passwords they had then.${done.aside ? `\nWhat was here before is in ${done.aside}. Delete that folder once you are sure.` : ""}`;
    } catch (error) {
      if (YES || !(error instanceof CopyError) || error.kind !== "password") throw error;
      if (password) console.log("That is not its password.");
      password = await question("This copy has a password. Type it and press Enter (just Enter to stop): ");
      if (!password) throw new Said("Nothing was changed.");
    }
  }
}

async function password(): Promise<string> {
  const [school] = await schoolsByStatus();
  if (!school) throw new Said("This server has no school yet.");
  const staff = (await forSchool(school.id).staff()).flatMap(({ admin, name, profileId }) => (profileId ? [{ name, profileId, admin }] : []));
  if (staff.length === 0) throw new Said("Nobody on the staff has an account yet.");
  const accounts = await accountsForProfiles(staff.map((s) => s.profileId));
  const one = await choose(`Who needs a new password at ${school.name}?`, staff, (s) => `${s.name}, ${accounts.get(s.profileId)?.signInName ?? ""}${s.admin ? " (administrator)" : ""}`);
  const fresh = newOneTimePassword(randomInt);
  await inTransaction(async () => {
    if (!(await resetPassword(one.profileId, fresh))) throw new Said("The password could not be changed.");
    await record({ action: "password-reset", said: `Gave ${one.name} a new password, from the server's own computer`, actor: { id: one.profileId, name: "The school's computer" }, schoolId: school.id });
  });
  return `\n${one.name} logs in with ${accounts.get(one.profileId)?.signInName} and this password, once, then chooses their own:\n\n    ${fresh}\n`;
}

async function main(): Promise<string> {
  const target = dbTarget();
  if (storeMode() !== "db" || target.driver !== "pglite") throw new Said("This is only for a school's own server.");
  const job = { copy, restore, password }[what ?? ""];
  if (!job) throw new Said("Say what to do: copy, restore or password.");
  if (!(await takeFolder(target.dir)).taken) throw new Said("Mindspark is running. Stop it first, then try again.");
  return job();
}

main()
  .then((said) => console.log(said))
  .catch((error: unknown) => {
    console.error(error instanceof Said || error instanceof CopyError ? `\n${error.message}` : error);
    process.exitCode = 1;
  })
  .finally(() => {
    ask.close();
    void closeDb();
  });
