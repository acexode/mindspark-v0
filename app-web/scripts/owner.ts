/**
 * Says who runs Mindspark: the person who may approve schools (docs/schools-design.md §3.1). Needs the database, and is run
 * on the server, so nobody can become the owner from a browser. On PGlite, stop the app first: one process per folder.
 *
 *   npm run owner -- ada@example.com                    # someone who already has an adult's account
 *   npm run owner -- ada@example.com --create "Ada Obi" # makes the account, with a password to change at first log-in
 *   npm run owner -- ada@example.com --remove
 *
 * The temporary password is printed once. MINDSPARK_OWNER_PASSWORD gives one instead (the browser tests do).
 */
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { HOME_COUNTRY } from "../lib/content/countries";
import type { Adult } from "../lib/domain/adults/types";
import { emailError, isAdultRole, normaliseEmail, passwordError, readRole } from "../lib/domain/auth/validation";
import { createAccountFor } from "../lib/server/auth";
import { classRepo } from "../lib/server/classes/store";
import { closeDb, getDb } from "../lib/server/db/client";
import { storeMode } from "../lib/server/db/config";
import { authUsers } from "../lib/server/db/schema";

const args = process.argv.slice(2);
const flag = (name: string) => (args.includes(name) ? (args[args.indexOf(name) + 1] ?? "") : undefined);

async function main(): Promise<string> {
  if (storeMode() !== "db") return "Schools need the database. Run this with MINDSPARK_STORE=db.";
  const email = normaliseEmail(args[0] ?? "");
  if (emailError(email)) return 'Say whose account: npm run owner -- name@example.com [--create "Name" | --remove]';
  const find = async () => (await (await getDb()).select().from(authUsers).where(eq(authUsers.email, email)))[0];

  let user = await find();
  let said = "";
  const name = flag("--create")?.trim();
  if (!user && name) {
    const password = process.env.MINDSPARK_OWNER_PASSWORD ?? randomBytes(9).toString("base64url");
    const problem = passwordError(password, email);
    if (problem) return problem;
    await createAccountFor({ kind: "email", identifier: email, name, password, profileId: crypto.randomUUID(), role: "adult" });
    user = await find();
    said = process.env.MINDSPARK_OWNER_PASSWORD ? "" : ` Their password for the first log-in is ${password}`;
  }
  if (!user) return `Nobody has an account with that email. Add --create "Their Name" to make one.`;
  if (!isAdultRole(readRole(user.role))) return "That is a student's account. Use an adult's.";

  const createdAt = user.createdAt.toISOString();
  const adult: Adult = (await classRepo().getTeacher(user.profileId)) ?? { id: user.profileId, name: user.name, country: HOME_COUNTRY, consent: { at: createdAt, noticeVersion: "" }, createdAt };
  const remove = args.includes("--remove");
  await classRepo().putTeacher({ ...adult, owner: remove ? undefined : true });
  return remove ? `${adult.name} can no longer approve schools.` : `${adult.name} can now approve schools.${said}`;
}

main()
  .then((said) => console.log(said))
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void closeDb());
