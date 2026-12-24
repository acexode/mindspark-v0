/**
 * For the browser tests only (scripts/e2e-schools.ts): the account of a teacher who signed up before schools did. Nobody can
 * become one now, but those who are keep logging in and keep their own classes, so the journeys need one to start from.
 */
import type { Adult } from "../lib/domain/adults/types";
import { createAccountFor } from "../lib/server/auth";
import { classRepo } from "../lib/server/classes/store";
import { closeDb } from "../lib/server/db/client";

const [identifier = "", name = ""] = process.argv.slice(2);
const password = process.env.MINDSPARK_OWNER_PASSWORD;

async function main() {
  if (!process.env.E2E_DATA_DIR || !password) throw new Error("This is only for the browser tests.");
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await createAccountFor({ kind: "username", identifier, name, password, profileId: id, role: "teacher" });
  await classRepo().putTeacher({ id, name, school: "Unity College, Kano", country: "NG", consent: { at: createdAt, noticeVersion: "" }, createdAt } satisfies Adult);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void closeDb());
